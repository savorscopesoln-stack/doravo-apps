package ke.co.doravocore.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.security.keystore.UserNotAuthenticatedException;
import android.util.Base64;

import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;

/**
 * 1.6.0: the phone's Doravo sign-in key, for "one fingerprint or face scan and you are in".
 *
 * A web page in a WebView cannot use website passkeys, so the app keeps its own key pair in the phone's secure
 * hardware (Android Keystore). The private key never leaves the phone and Android refuses to use it unless the
 * person proved who they are in the last {@link #VALID_S} seconds: a fingerprint, a face scan Android rates
 * "strong", or the phone's PIN / pattern / password. The server keeps only the public key
 * (backend routes/appKey.js) and checks the signature of a one-time challenge.
 *
 * One key per phone (the last account that turned it on). Key id and nothing else are kept in the app's settings.
 */
final class BioKey {
    private BioKey() { }

    static final String ALIAS = "doravo_signin";
    static final int VALID_S = 20;
    private static final String STORE = "AndroidKeyStore";

    /** Thrown when the key was deleted by Android (fingerprints or the screen lock changed). */
    static final class Invalid extends Exception { Invalid(Throwable t) { super(t); } }
    /** Thrown when the person has not proved who they are recently: ask for the scan, then sign again. */
    static final class NeedsAuth extends Exception { NeedsAuth(Throwable t) { super(t); } }

    /** The phone has a secure screen lock (PIN / pattern / password); fingerprint and face need one. */
    static boolean deviceSecure(Context c) {
        try {
            KeyguardManager k = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
            return k != null && k.isDeviceSecure();
        } catch (Throwable t) { return false; }
    }

    /** Fingerprint / strong face, or the phone's PIN as the backup, can be asked for on this phone. */
    static boolean canAuthenticate(Context c) {
        if (!deviceSecure(c)) return false;
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                android.hardware.biometrics.BiometricManager bm = c.getSystemService(android.hardware.biometrics.BiometricManager.class);
                if (bm == null) return true;
                int r = bm.canAuthenticate(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG
                    | android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                return r == android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS;
            } catch (Throwable t) { return true; }
        }
        return true;   // Android 7 to 10: the screen lock (which takes the fingerprint on most phones)
    }

    static String keyId(SharedPreferences p) { return p.getString("bioKeyId", ""); }

    /** This phone has a key and Android still has it. */
    static boolean hasKey(SharedPreferences p) {
        if (keyId(p).isEmpty()) return false;
        try {
            KeyStore ks = KeyStore.getInstance(STORE);
            ks.load(null);
            return ks.containsAlias(ALIAS);
        } catch (Throwable t) { return false; }
    }

    static void forget(SharedPreferences p) {
        p.edit().remove("bioKeyId").apply();
        try {
            KeyStore ks = KeyStore.getInstance(STORE);
            ks.load(null);
            if (ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS);
        } catch (Throwable ignored) { }
    }

    /** A new key (replacing any old one). Returns { keyId, publicKey (X.509 SPKI, base64) }. */
    @SuppressWarnings("deprecation")
    static String[] create(SharedPreferences p) throws Exception {
        forget(p);
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
            .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
            .setDigests(KeyProperties.DIGEST_SHA256)
            .setUserAuthenticationRequired(true);
        if (Build.VERSION.SDK_INT >= 30) {
            b.setUserAuthenticationParameters(VALID_S, KeyProperties.AUTH_BIOMETRIC_STRONG | KeyProperties.AUTH_DEVICE_CREDENTIAL);
        } else {
            b.setUserAuthenticationValidityDurationSeconds(VALID_S);
        }
        KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, STORE);
        g.initialize(b.build());
        java.security.KeyPair kp = g.generateKeyPair();
        byte[] rnd = new byte[18];
        new SecureRandom().nextBytes(rnd);
        String id = Base64.encodeToString(rnd, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        p.edit().putString("bioKeyId", id).apply();
        return new String[]{id, Base64.encodeToString(kp.getPublic().getEncoded(), Base64.NO_WRAP)};
    }

    /** ECDSA P-256 / SHA-256 signature of the text (DER, base64). */
    static String sign(String text) throws Invalid, NeedsAuth, Exception {
        KeyStore ks = KeyStore.getInstance(STORE);
        ks.load(null);
        java.security.Key k = ks.getKey(ALIAS, null);
        if (!(k instanceof PrivateKey)) throw new IllegalStateException("no key");
        try {
            Signature s = Signature.getInstance("SHA256withECDSA");
            s.initSign((PrivateKey) k);
            s.update(text.getBytes("UTF-8"));
            return Base64.encodeToString(s.sign(), Base64.NO_WRAP);
        } catch (KeyPermanentlyInvalidatedException e) {
            throw new Invalid(e);
        } catch (UserNotAuthenticatedException e) {
            throw new NeedsAuth(e);
        } catch (java.security.InvalidKeyException e) {
            // some phones wrap the two above
            Throwable c = e.getCause();
            if (e instanceof KeyPermanentlyInvalidatedException || c instanceof KeyPermanentlyInvalidatedException) throw new Invalid(e);
            throw new NeedsAuth(e);
        } catch (java.security.SignatureException e) {
            // Android 7-9 report "not authenticated" when signing
            throw new NeedsAuth(e);
        }
    }
}
