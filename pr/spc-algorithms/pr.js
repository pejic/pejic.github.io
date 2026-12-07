/* exported createPaymentCredential */
/* exported onBuyClicked */
/* exported onCredParamsInput */
/* exported onOmitBbkParamsChanged */
/* exported toggleCredParam */

const CRED_PARAM_EDITORS = Object.freeze({
  pubKeyCredParams: Object.freeze({
    textareaId: 'pubkey-json',
    summaryId: 'pubkey-summary',
    errorId: 'pubkey-error',
  }),
  browserBoundPubKeyCredParams: Object.freeze({
    textareaId: 'bbk-json',
    summaryId: 'bbk-summary',
    errorId: 'bbk-error',
    omitCheckboxId: 'omit-bbk-params',
  }),
});

const COSE_ALG_NAMES = Object.freeze({
  '-7': 'ES256',
  '-8': 'EdDSA',
  '-9': 'ESP256',
  '-19': 'Ed25519',
  '-35': 'ES384',
  '-36': 'ES512',
  '-37': 'PS256',
  '-38': 'PS384',
  '-39': 'PS512',
  '-47': 'ES256K',
  '-48': 'ML-DSA-44',
  '-49': 'ML-DSA-65',
  '-50': 'ML-DSA-87',
  '-51': 'ESP384',
  '-52': 'ESP512',
  '-53': 'Ed448',
  '-257': 'RS256',
  '-258': 'RS384',
  '-259': 'RS512',
});

const COSE_KEY_TYPE_NAMES = Object.freeze({
  1: 'OKP',
  2: 'EC2',
  3: 'RSA',
  4: 'Symmetric',
  5: 'HSS-LMS',
  6: 'WalnutDSA',
  7: 'AKP',
});

/**
 * Formats a numeric COSE algorithm identifier with its registry name.
 * @param {number} alg - COSE algorithm integer identifier.
 * @return {string} Human-readable label.
 */
function formatCoseAlg(alg) {
  const name = COSE_ALG_NAMES[String(alg)];
  return name ? `${alg} (${name})` : `${alg} (unknown)`;
}

/**
 * Formats a numeric COSE key type identifier with its registry name.
 * @param {number} kty - COSE key type integer identifier.
 * @return {string} Human-readable label.
 */
function formatCoseKeyType(kty) {
  const name = COSE_KEY_TYPE_NAMES[kty];
  return name ? `${kty} (${name})` : `${kty} (unknown)`;
}

/**
 * Formats a PublicKeyCredentialParameters array (or undefined) for display.
 * @param {Array<{type: string, alg: number}>|undefined} params
 * @return {string} Human-readable summary.
 */
function formatCredParamsSummary(params) {
  if (params === undefined) {
    return 'omitted (spec/UA default)';
  }
  if (params.length === 0) {
    return '[] (empty)';
  }
  return '[' + params.map((p) => formatCoseAlg(p.alg)).join(', ') + ']';
}

/**
 * Formats a PublicKeyCredentialParameters array as one-entry-per-line JSON.
 * @param {Array<{type: string, alg: number}>} params
 * @return {string} JSON text for the editor textarea.
 */
function formatCredParamsJson(params) {
  if (params.length === 0) {
    return '[]';
  }
  return '[\n' + params.map((p) => '  ' + JSON.stringify(p)).join(',\n') +
      '\n]';
}

/**
 * Returns whether the given editor is currently bypassed via its omit checkbox.
 * @param {object} editor - Entry from CRED_PARAM_EDITORS.
 * @return {boolean}
 */
function isEditorOmitted(editor) {
  if (!editor.omitCheckboxId) {
    return false;
  }
  const omitCheckbox = document.getElementById(editor.omitCheckboxId);
  return Boolean(omitCheckbox && omitCheckbox.checked);
}

/**
 * Parses and validates the JSON array in the editor textarea.
 * @param {string} groupName - Key in CRED_PARAM_EDITORS.
 * @return {{params: Array<{type: string, alg: number}>|undefined}|
 *     {error: string}}
 */
function parseCredParams(groupName) {
  const editor = CRED_PARAM_EDITORS[groupName];
  if (isEditorOmitted(editor)) {
    return {params: undefined};
  }
  const textarea = document.getElementById(editor.textareaId);
  let parsed;
  try {
    parsed = JSON.parse(textarea.value);
  } catch (err) {
    return {error: `Invalid JSON: ${err.message}`};
  }
  if (!Array.isArray(parsed)) {
    return {error: 'Expected a JSON array.'};
  }
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry) ||
        typeof entry.type !== 'string' || !Number.isInteger(entry.alg)) {
      return {
        error: `Entry ${i} must be an object with string "type" and integer ` +
            `"alg".`,
      };
    }
  }
  return {params: parsed};
}

/**
 * Synchronizes disabled state, validation error, summary text, and toggle
 * button indicators from the editor textarea.
 * @param {string} groupName - Key in CRED_PARAM_EDITORS.
 */
function syncAlgEditor(groupName) {
  const editor = CRED_PARAM_EDITORS[groupName];
  const omitted = isEditorOmitted(editor);
  const textarea = document.getElementById(editor.textareaId);
  const buttons = document.querySelectorAll(
      `button[data-group="${groupName}"]`);
  if (textarea) {
    textarea.disabled = omitted;
  }
  for (const button of buttons) {
    button.disabled = omitted;
  }
  const result = parseCredParams(groupName);
  const errorEl = document.getElementById(editor.errorId);
  if (errorEl) {
    errorEl.textContent = result.error || '';
  }
  const summaryEl = document.getElementById(editor.summaryId);
  if (summaryEl) {
    summaryEl.textContent = result.error ?
        '(invalid JSON)' :
        formatCredParamsSummary(result.params);
  }
  // Keep previous button states intact while omitted or mid-edit.
  if (result.error || result.params === undefined) {
    return;
  }
  const selectedAlgs = new Set(result.params.map((p) => p.alg));
  for (const button of buttons) {
    const selected = selectedAlgs.has(Number(button.dataset.alg));
    button.setAttribute('aria-pressed', String(selected));
    if (button.firstElementChild) {
      button.firstElementChild.textContent = selected ? '−' : '+';
    }
  }
}

/**
 * Updates UI state when the user edits an algorithm JSON textarea directly.
 * @param {string} groupName - Key in CRED_PARAM_EDITORS.
 */
function onCredParamsInput(groupName) {
  syncAlgEditor(groupName);
}

/**
 * Removes matching entries for `alg`, or appends it to the end when absent.
 * Leaves the textarea unmodified if it currently contains invalid JSON.
 * @param {string} groupName - Key in CRED_PARAM_EDITORS.
 * @param {number} alg - COSE algorithm integer identifier.
 */
function toggleCredParam(groupName, alg) {
  const editor = CRED_PARAM_EDITORS[groupName];
  const result = parseCredParams(groupName);
  if (result.error || result.params === undefined) {
    syncAlgEditor(groupName);
    return;
  }
  const exists = result.params.some((p) => p.alg === alg);
  const next = exists ?
      result.params.filter((p) => p.alg !== alg) :
      result.params.concat([{type: 'public-key', alg}]);
  document.getElementById(editor.textareaId).value = formatCredParamsJson(next);
  syncAlgEditor(groupName);
}

/**
 * Updates BBK editor disabled state and summary when the omit toggle changes.
 */
function onOmitBbkParamsChanged() {
  syncAlgEditor('browserBoundPubKeyCredParams');
}

/**
 * Extracts COSE key metadata (kty, alg) from a credential's browser-bound key.
 * @param {PublicKeyCredential} credential
 * @return {object} Inspection summary.
 */
function inspectBrowserBoundKey(credential) {
  const clientDataText = new TextDecoder().decode(
      new Uint8Array(credential.response.clientDataJSON));
  const clientData = JSON.parse(clientDataText);
  const publicKeyBase64 = clientData?.payment?.browserBoundPublicKey;
  const clientExtensionResults = credential.getClientExtensionResults();
  const signature =
      clientExtensionResults?.payment?.browserBoundSignature?.signature;

  if (publicKeyBase64 === undefined) {
    return {
      present: false,
      hasSignature: signature !== undefined,
    };
  }

  try {
    const encoded = base64urlToUint8Array(publicKeyBase64);
    // Cbor is defined in ../webauthn_util.js.
    const cbor = new Cbor(encoded).getCBOR();
    return {
      present: true,
      hasSignature: signature !== undefined,
      kty: cbor[1],
      alg: cbor[3],
    };
  } catch (err) {
    return {
      present: true,
      hasSignature: signature !== undefined,
      decodeError: String(err),
    };
  }
}

/**
 * Logs browser-bound key COSE metadata and runs signature verification when
 * supported by spc_bbk_util.js.
 * @param {PublicKeyCredential} credential
 */
async function logAndVerifyBrowserBoundKey(credential) {
  const bbkInfo = inspectBrowserBoundKey(credential);
  if (!bbkInfo.present) {
    const verificationResult = await verifyBrowserBoundKey(
        credential, [cose_key_type_ec2, cose_key_type_rsa]);
    info(`Browser-bound key: ${verificationResult}`);
    return;
  }
  if (bbkInfo.decodeError) {
    error('Failed to decode browser-bound public key CBOR: ' +
        bbkInfo.decodeError);
    return;
  }
  info(`Browser-bound key COSE metadata: ` +
      `kty=${formatCoseKeyType(bbkInfo.kty)}, ` +
      `alg=${formatCoseAlg(bbkInfo.alg)}`);
  if (!bbkInfo.hasSignature) {
    error('Browser-bound public key present without browserBoundSignature.');
    return;
  }
  if (bbkInfo.kty === cose_key_type_ec2 && bbkInfo.alg === ES256_ID) {
    const verificationResult = await verifyBrowserBoundKey(
        credential, [cose_key_type_ec2]);
    info(`Browser-bound key verification: ${verificationResult}`);
  } else {
    info('Browser-bound key verification: signature present ' +
        '(WebCrypto verification in spc_bbk_util.js only covers ES256).');
  }
}

/**
 * Creates a payment credential with the selected algorithm parameters.
 * @param {string} windowLocalStorageIdentifier
 */
async function createPaymentCredential(windowLocalStorageIdentifier) {
  try {
    const pubKeyResult = parseCredParams('pubKeyCredParams');
    if (pubKeyResult.error) {
      error(`pubKeyCredParams: ${pubKeyResult.error}`);
      return;
    }
    const bbkResult = parseCredParams('browserBoundPubKeyCredParams');
    if (bbkResult.error) {
      error(`browserBoundPubKeyCredParams: ${bbkResult.error}`);
      return;
    }
    const pubKeyCredParams = pubKeyResult.params;
    const browserBoundPubKeyCredParams = bbkResult.params;
    info(`Enrolling ${windowLocalStorageIdentifier}\n` +
        `  pubKeyCredParams: ${JSON.stringify(pubKeyCredParams)}\n` +
        `  extensions.payment.browserBoundPubKeyCredParams: ` +
        (browserBoundPubKeyCredParams !== undefined ?
            JSON.stringify(browserBoundPubKeyCredParams) :
            'omitted (spec/UA default)'));

    const publicKeyCredential = await createCredential(
        /*setPaymentExtension=*/true, {
          pubKeyCredParamsOverride: pubKeyCredParams,
          browserBoundPubKeyCredParamsOverride: browserBoundPubKeyCredParams,
        });
    console.log(publicKeyCredential);
    window.localStorage.setItem(windowLocalStorageIdentifier,
        arrayBufferToBase64(publicKeyCredential.rawId));
    if (publicKeyCredential.response &&
        typeof publicKeyCredential.response.getPublicKeyAlgorithm ===
            'function') {
      const returnedAlg = publicKeyCredential.response.getPublicKeyAlgorithm();
      info(`Passkey algorithm (getPublicKeyAlgorithm): ` +
          `${formatCoseAlg(returnedAlg)}`);
    }
    info(windowLocalStorageIdentifier + ' enrolled: ' + objectToString(
        publicKeyCredential) + '\n' + 'Extensions: ' +
        extensionsOutputToString(publicKeyCredential));
    await logAndVerifyBrowserBoundKey(publicKeyCredential);
  } catch (err) {
    error(err);
  }
}

/**
 * Launches a PaymentRequest for SPC with the selected BBK algorithm parameters.
 * @param {string} windowLocalStorageIdentifier
 */
async function onBuyClicked(windowLocalStorageIdentifier) {
  try {
    const storedCredentialId =
        window.localStorage.getItem(windowLocalStorageIdentifier);
    if (!storedCredentialId) {
      error(`No credential enrolled for ${windowLocalStorageIdentifier}. ` +
          `Enroll first.`);
      return;
    }
    const bbkResult = parseCredParams('browserBoundPubKeyCredParams');
    if (bbkResult.error) {
      error(`browserBoundPubKeyCredParams: ${bbkResult.error}`);
      return;
    }
    const browserBoundPubKeyCredParams = bbkResult.params;
    info(`Paying with ${windowLocalStorageIdentifier}\n` +
        `  browserBoundPubKeyCredParams: ` +
        (browserBoundPubKeyCredParams !== undefined ?
            JSON.stringify(browserBoundPubKeyCredParams) :
            'omitted (spec/UA default)'));

    const spcData = {
      credentialIds: [base64ToArray(storedCredentialId)],
      paymentEntitiesLogos: [
        {
          url: 'https://rsolomakhin.github.io/static/sync-network-logo.png',
          label: 'Sync Network',
        },
        {
          url: 'https://rsolomakhin.github.io/static/troy-alt-logo.png',
          label: 'TroyBank',
        },
      ],
    };
    if (window.location.protocol !== 'https:') {
      // SPC requires payeeOrigin to be HTTPS; fall back to payeeName when
      // testing on local HTTP (e.g. _tools/local_test_server/serve.js).
      spcData.payeeName = window.location.host;
    }
    if (browserBoundPubKeyCredParams !== undefined) {
      spcData.browserBoundPubKeyCredParams = browserBoundPubKeyCredParams;
    }

    const request = createSPCPaymentRequest(spcData);

    try {
      const canMakePayment = await request.canMakePayment();
      info(`canMakePayment result: ${canMakePayment}`);
    } catch (err) {
      error(`Error from canMakePayment: ${err.message}`);
    }

    const response = await request.show();
    await response.complete('success');
    console.log(response);
    info(windowLocalStorageIdentifier + ' payment response: ' +
        objectToString(response) + '\n' + 'Extensions: ' +
        extensionsOutputToString(response.details));
    await logAndVerifyBrowserBoundKey(response.details);
  } catch (err) {
    error(err);
  }
}

/**
 * Formats getClientExtensionResults() for display.
 * @param {PublicKeyCredential} credentialInfoAssertion
 * @return {string} Pretty-printed JSON.
 */
function extensionsOutputToString(credentialInfoAssertion) {
  const clientExtensionResults =
      credentialInfoAssertion.getClientExtensionResults();
  if (clientExtensionResults.payment !== undefined) {
    if (clientExtensionResults.payment.browserBoundSignature !== undefined) {
      const browserBoundSignature =
          clientExtensionResults.payment.browserBoundSignature;
      if (browserBoundSignature.signature instanceof ArrayBuffer) {
        browserBoundSignature.signature =
            arrayBufferToBase64(browserBoundSignature.signature);
      }
    }
  }
  return JSON.stringify(
      clientExtensionResults, /*replacer=*/ undefined, /*space=*/ 2);
}

if (typeof document !== 'undefined') {
  syncAlgEditor('pubKeyCredParams');
  syncAlgEditor('browserBoundPubKeyCredParams');
}

if (typeof PublicKeyCredential !== 'undefined') {
  if (PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
    PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then((available) => {
          info(`isUserVerifyingPlatformAuthenticatorAvailable: ${available}`);
        }).catch((err) => {
          error(`Error when calling ` +
              `isUserVerifyingPlatformAuthenticatorAvailable: ${err.message}`);
        });
  } else {
    error('PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ' +
        'method not detected');
  }
} else if (typeof window !== 'undefined') {
  error('PublicKeyCredential interface not detected');
}

if (typeof PaymentRequest !== 'undefined' &&
    PaymentRequest.securePaymentConfirmationAvailability) {
  PaymentRequest.securePaymentConfirmationAvailability()
      .then((available) => {
        info(`PaymentRequest.securePaymentConfirmationAvailability: ` +
            `${available}`);
      }).catch((err) => {
        error(`Error when calling ` +
            `PaymentRequest.securePaymentConfirmationAvailability: ` +
            `${err.message}`);
      });
} else if (typeof window !== 'undefined') {
  info('PaymentRequest.securePaymentConfirmationAvailability method not ' +
      'available');
}
