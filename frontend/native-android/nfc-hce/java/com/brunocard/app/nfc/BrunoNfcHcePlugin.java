package com.brunocard.app.nfc;

import android.app.Activity;
import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.nfc.NdefMessage;
import android.nfc.NdefRecord;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.cardemulation.CardEmulation;
import android.nfc.tech.Ndef;
import android.os.Build;
import android.os.Bundle;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * JS bridge:
 *  - isSupported() / startEmulation({url}) / stopEmulation(): el teléfono EMITE la tarjeta como tag NFC (HCE).
 *    En Android 15+ además apaga el sondeo propio mientras emite (solo «escucha»), para que el otro teléfono
 *    lo lea como un tag normal y no intente una conexión P2P (la que mostraba «usa el correo / Quick Share»).
 *  - startReader() / stopReader(): el teléfono RECIBE en modo lector (enableReaderMode). El modo lector apaga el
 *    P2P y la emulación propia, así dos Android no se «pelean» al tocarse. Emite el evento "tagUrl" {url}.
 */
@CapacitorPlugin(name = "BrunoNfcHce")
public class BrunoNfcHcePlugin extends Plugin {

    private boolean reading = false;
    private boolean emitting = false;

    private NfcAdapter adapter() { return NfcAdapter.getDefaultAdapter(getContext()); }

    private boolean supported() {
        PackageManager pm = getContext().getPackageManager();
        return pm.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION) && adapter() != null;
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        NfcAdapter a = adapter();
        ret.put("supported", supported());
        ret.put("reader", a != null);
        ret.put("enabled", a != null && a.isEnabled());
        call.resolve(ret);
    }

    // ───────────── emitir (HCE) ─────────────
    @PluginMethod
    public void startEmulation(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) { call.reject("url requerida"); return; }
        if (!supported()) { call.reject("Este dispositivo no soporta emulación NFC (HCE)"); return; }
        NfcAdapter a = adapter();
        if (a != null && !a.isEnabled()) { call.reject("NFC_DISABLED"); return; }
        final Activity act = getActivity();
        act.runOnUiThread(() -> {
            stopReaderInternal(act);
            NdefHostApduService.currentUrl = url;
            emitting = true;
            try {
                CardEmulation ce = CardEmulation.getInstance(adapter());
                ce.setPreferredService(act, new ComponentName(getContext(), NdefHostApduService.class));
            } catch (Exception ignored) { }
            listenOnly(act, true);
            JSObject ret = new JSObject();
            ret.put("emulating", true);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void stopEmulation(PluginCall call) {
        final Activity act = getActivity();
        act.runOnUiThread(() -> { stopEmulationInternal(act); call.resolve(); });
    }

    private void stopEmulationInternal(Activity act) {
        NdefHostApduService.currentUrl = null;
        if (!emitting) return;
        emitting = false;
        try { CardEmulation.getInstance(adapter()).unsetPreferredService(act); } catch (Exception ignored) { }
        listenOnly(act, false);
    }

    /** Android 15+: mientras emitimos, no sondeamos (solo escuchamos) → el otro teléfono nos lee como tag. */
    private void listenOnly(Activity act, boolean on) {
        if (Build.VERSION.SDK_INT < 35) return;
        try {
            NfcAdapter a = adapter();
            if (a == null) return;
            if (on) a.setDiscoveryTechnology(act, NfcAdapter.FLAG_READER_DISABLE, NfcAdapter.FLAG_LISTEN_KEEP);
            else a.resetDiscoveryTechnology(act);
        } catch (Throwable ignored) { }
    }

    // ───────────── recibir (modo lector) ─────────────
    @PluginMethod
    public void startReader(PluginCall call) {
        NfcAdapter a = adapter();
        if (a == null) { call.reject("NFC no disponible"); return; }
        if (!a.isEnabled()) { call.reject("NFC_DISABLED"); return; }
        final Activity act = getActivity();
        act.runOnUiThread(() -> {
            stopEmulationInternal(act);
            Bundle opts = new Bundle();
            opts.putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250);
            int flags = NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B | NfcAdapter.FLAG_READER_NFC_F | NfcAdapter.FLAG_READER_NFC_V;
            try {
                a.enableReaderMode(act, this::onTag, flags, opts);
                reading = true;
                call.resolve();
            } catch (Exception e) { call.reject(e.getMessage()); }
        });
    }

    @PluginMethod
    public void stopReader(PluginCall call) {
        final Activity act = getActivity();
        act.runOnUiThread(() -> { stopReaderInternal(act); call.resolve(); });
    }

    private void stopReaderInternal(Activity act) {
        if (!reading) return;
        reading = false;
        try { NfcAdapter a = adapter(); if (a != null) a.disableReaderMode(act); } catch (Exception ignored) { }
    }

    private void onTag(Tag tag) {
        String url = null;
        try {
            Ndef ndef = Ndef.get(tag);
            if (ndef != null) {
                NdefMessage msg = ndef.getCachedNdefMessage();
                if (msg == null) { ndef.connect(); msg = ndef.getNdefMessage(); ndef.close(); }
                if (msg != null) for (NdefRecord r : msg.getRecords()) {
                    Uri u = r.toUri();
                    if (u != null && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))) { url = u.toString(); break; }
                }
            }
        } catch (Exception ignored) { }
        JSObject ev = new JSObject();
        if (url != null) { ev.put("url", url); notifyListeners("tagUrl", ev); }
        else { ev.put("error", "NO_LINK"); notifyListeners("tagError", ev); }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        // El sistema exige soltar el modo lector / la preferencia al salir; al volver, la pantalla los pide otra vez.
        Activity act = getActivity();
        if (act != null) { stopReaderInternal(act); if (emitting) { listenOnly(act, false); } }
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        Activity act = getActivity();
        if (act != null && emitting) {
            try { CardEmulation.getInstance(adapter()).setPreferredService(act, new ComponentName(getContext(), NdefHostApduService.class)); } catch (Exception ignored) { }
            listenOnly(act, true);
        }
        notifyListeners("resumed", new JSObject());
    }
}
