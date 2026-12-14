package com.brunocard.app.screen;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * B-Gamer · grabación nativa de la pantalla (Android) en la resolución real del teléfono, hasta 60 fps y alta tasa de bits.
 * JS: BrunoScreenCapture.start({ fps, bitrate, mic }) → { recording: true } · stop() → { path, uri, mime, width, height }
 * El video queda en la galería (Películas/BRUNO) y su ruta se devuelve para publicarlo como Reel en B-Gamer.
 * Nota: el sonido se toma del micrófono (tu voz y el sonido del juego por el altavoz). El audio interno del juego
 * (AudioPlaybackCapture) queda como siguiente paso porque necesita mezclar pistas con MediaCodec.
 */
@CapacitorPlugin(name = "BrunoScreenCapture", permissions = { @Permission(alias = "microphone", strings = { android.Manifest.permission.RECORD_AUDIO }) })
public class BrunoScreenCapturePlugin extends Plugin {
    private MediaProjection projection;
    private VirtualDisplay display;
    private MediaRecorder recorder;
    private File outFile;
    private int width, height;
    private PluginCall pending;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP);
        r.put("internalAudio", false);
        call.resolve(r);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (recorder != null) { call.reject("already-recording"); return; }
        if (call.getBoolean("mic", true) && getPermissionState("microphone") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "afterMicPermission");
            return;
        }
        askProjection(call);
    }

    @com.getcapacitor.annotation.PermissionCallback
    private void afterMicPermission(PluginCall call) { askProjection(call); }

    private void askProjection(PluginCall call) {
        // Android 14 exige el servicio en primer plano antes de obtener la proyección
        Intent svc = new Intent(getContext(), ScreenCaptureService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getContext().startForegroundService(svc); else getContext().startService(svc);
        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        pending = call;
        startActivityForResult(call, mpm.createScreenCaptureIntent(), "onProjection");
    }

    @ActivityCallback
    private void onProjection(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            stopService();
            call.reject("cancelled");
            return;
        }
        // pequeña espera para que el servicio quede en primer plano (requisito de Android 14)
        new Handler(Looper.getMainLooper()).postDelayed(() -> begin(call, result), 250);
    }

    private void begin(PluginCall call, ActivityResult result) {
        try {
            MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
            projection = mpm.getMediaProjection(result.getResultCode(), result.getData());
            if (Build.VERSION.SDK_INT >= 34) {
                projection.registerCallback(new MediaProjection.Callback() { @Override public void onStop() { release(); } }, new Handler(Looper.getMainLooper()));
            }
            DisplayMetrics dm = new DisplayMetrics();
            WindowManager wm = (WindowManager) getContext().getSystemService(Context.WINDOW_SERVICE);
            wm.getDefaultDisplay().getRealMetrics(dm);
            // múltiplos de 16 para el codificador de video
            width = (dm.widthPixels / 16) * 16;
            height = (dm.heightPixels / 16) * 16;
            int fps = Math.max(24, Math.min(60, call.getInt("fps", 60)));
            int bitrate = call.getInt("bitrate", (int) Math.min(40_000_000L, (long) width * height * fps / 8));
            boolean mic = call.getBoolean("mic", true);

            outFile = new File(getContext().getCacheDir(), "bgamer_" + System.currentTimeMillis() + ".mp4");
            recorder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? new MediaRecorder(getContext()) : new MediaRecorder();
            if (mic) recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setVideoSource(MediaRecorder.VideoSource.SURFACE);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setOutputFile(outFile.getAbsolutePath());
            recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
            recorder.setVideoSize(width, height);
            recorder.setVideoFrameRate(fps);
            recorder.setVideoEncodingBitRate(bitrate);
            if (mic) {
                recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                recorder.setAudioEncodingBitRate(192_000);
                recorder.setAudioSamplingRate(48_000);
            }
            recorder.prepare();
            display = projection.createVirtualDisplay("BGamerCapture", width, height, dm.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, recorder.getSurface(), null, null);
            recorder.start();
            JSObject r = new JSObject();
            r.put("recording", true);
            r.put("width", width);
            r.put("height", height);
            r.put("fps", fps);
            call.resolve(r);
        } catch (Exception e) {
            release();
            call.reject("start-failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (recorder == null) { call.reject("not-recording"); return; }
        try { recorder.stop(); } catch (Exception ignored) { }
        File f = outFile;
        int w = width, h = height;
        release();
        if (f == null || !f.exists() || f.length() == 0) { call.reject("empty"); return; }
        JSObject r = new JSObject();
        r.put("path", f.getAbsolutePath());
        r.put("mime", "video/mp4");
        r.put("width", w);
        r.put("height", h);
        r.put("size", f.length());
        // copia en la galería del teléfono (Películas/BRUNO)
        try { Uri uri = saveToGallery(f); if (uri != null) r.put("uri", uri.toString()); } catch (Exception ignored) { }
        call.resolve(r);
    }

    private Uri saveToGallery(File f) throws Exception {
        ContentResolver cr = getContext().getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Video.Media.DISPLAY_NAME, f.getName());
        v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) v.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/BRUNO");
        Uri uri = cr.insert(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY) : MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
        if (uri == null) return null;
        try (InputStream in = new FileInputStream(f); OutputStream out = cr.openOutputStream(uri)) {
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        return uri;
    }

    private void release() {
        try { if (display != null) display.release(); } catch (Exception ignored) { }
        try { if (recorder != null) recorder.release(); } catch (Exception ignored) { }
        try { if (projection != null) projection.stop(); } catch (Exception ignored) { }
        display = null; recorder = null; projection = null;
        stopService();
    }

    private void stopService() {
        try { getContext().stopService(new Intent(getContext(), ScreenCaptureService.class)); } catch (Exception ignored) { }
    }

    @Override
    protected void handleOnDestroy() { release(); }
}
