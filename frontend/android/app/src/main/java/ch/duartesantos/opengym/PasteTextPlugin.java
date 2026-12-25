package ch.duartesantos.opengym;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The text on the clipboard, for the Paste button of the box's session (lib/boxday/paste.ts): the
 * WebView has no way to let the page read it. Read only when the button is tapped; Android shows
 * its own notice when it is.
 *
 * Usage from JS:
 *   registerPlugin('PasteText').read()   // { text }, '' when there is no text
 */
@CapacitorPlugin(name = "PasteText")
public class PasteTextPlugin extends Plugin {
    @PluginMethod
    public void read(PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null) {
            call.reject("no activity");
            return;
        }
        activity.runOnUiThread(() -> {
            String text = "";
            try {
                ClipboardManager board = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
                ClipData clip = board == null ? null : board.getPrimaryClip();
                if (clip != null && clip.getItemCount() > 0) {
                    CharSequence got = clip.getItemAt(0).coerceToText(activity);
                    if (got != null) text = got.toString();
                }
            } catch (RuntimeException e) {
                call.reject("clipboard not readable");
                return;
            }
            JSObject out = new JSObject();
            out.put("text", text);
            call.resolve(out);
        });
    }
}
