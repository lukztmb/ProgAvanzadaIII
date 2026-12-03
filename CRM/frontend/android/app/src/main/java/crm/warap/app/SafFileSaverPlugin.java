package crm.warap.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Native Capacitor 8 plugin using Android Storage Access Framework (SAF)
 * so users can choose the exact destination folder/filename for database CSV exports
 * without legacy WRITE_EXTERNAL_STORAGE permissions (Android 10-15+ compatible).
 */
@CapacitorPlugin(name = "SafFileSaver")
public class SafFileSaverPlugin extends Plugin {

    @PluginMethod
    public void saveFile(PluginCall call) {
        String filename = call.getString("filename");
        String mimeType = call.getString("mimeType", "text/csv");
        String content = call.getString("content");

        if (filename == null || filename.trim().isEmpty()) {
            call.reject("filename is required");
            return;
        }
        if (content == null) {
            call.reject("content is required");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, filename);

        startActivityForResult(call, intent, "handleSaveFileResult");
    }

    @ActivityCallback
    private void handleSaveFileResult(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject cancelledRes = new JSObject();
            cancelledRes.put("saved", false);
            cancelledRes.put("cancelled", true);
            call.resolve(cancelledRes);
            return;
        }

        Uri targetUri = result.getData().getData();
        String content = call.getString("content", "");
        String fallbackName = call.getString("filename", "export.csv");

        try {
            writeUtf8ToUri(targetUri, content);
            JSObject res = new JSObject();
            res.put("saved", true);
            res.put("cancelled", false);
            res.put("uri", targetUri.toString());
            res.put("displayName", queryDisplayName(targetUri, fallbackName));
            call.resolve(res);
        } catch (IOException ex) {
            call.reject("Failed to write exported file: " + ex.getMessage(), ex);
        }
    }

    @PluginMethod
    public void saveMultipleFiles(PluginCall call) {
        JSArray files = call.getArray("files");
        if (files == null || files.length() == 0) {
            call.reject("files array is required and must not be empty");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
            Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        );

        startActivityForResult(call, intent, "handleSaveMultipleFilesResult");
    }

    @ActivityCallback
    private void handleSaveMultipleFilesResult(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject cancelledRes = new JSObject();
            cancelledRes.put("saved", false);
            cancelledRes.put("cancelled", true);
            cancelledRes.put("count", 0);
            call.resolve(cancelledRes);
            return;
        }

        Uri treeUri = result.getData().getData();
        JSArray files = call.getArray("files");
        if (files == null) {
            call.reject("Missing files payload after folder selection");
            return;
        }

        ContentResolver resolver = getContext().getContentResolver();
        String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
        Uri parentDocumentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);

        JSArray savedFiles = new JSArray();
        try {
            for (int i = 0; i < files.length(); i++) {
                JSONObject item = files.getJSONObject(i);
                String filename = item.optString("filename", "export_" + i + ".csv");
                String mimeType = item.optString("mimeType", "text/csv");
                String content = item.optString("content", "");

                Uri createdUri = DocumentsContract.createDocument(resolver, parentDocumentUri, mimeType, filename);
                if (createdUri == null) {
                    throw new IOException("Could not create document '" + filename + "' in selected folder.");
                }

                writeUtf8ToUri(createdUri, content);

                JSObject entry = new JSObject();
                entry.put("filename", queryDisplayName(createdUri, filename));
                entry.put("uri", createdUri.toString());
                savedFiles.put(entry);
            }

            JSObject res = new JSObject();
            res.put("saved", true);
            res.put("cancelled", false);
            res.put("count", savedFiles.length());
            res.put("folderUri", treeUri.toString());
            res.put("files", savedFiles);
            call.resolve(res);
        } catch (IOException | JSONException | SecurityException ex) {
            call.reject("Failed to write exported files to selected folder: " + ex.getMessage(), ex);
        }
    }

    private void writeUtf8ToUri(Uri uri, String content) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
            if (out == null) {
                throw new IOException("Unable to open output stream for URI: " + uri);
            }
            out.write(content.getBytes(StandardCharsets.UTF_8));
            out.flush();
        }
    }

    private String queryDisplayName(Uri uri, String fallback) {
        ContentResolver resolver = getContext().getContentResolver();
        try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.isEmpty()) {
                        return name;
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall back to requested filename
        }
        return fallback;
    }
}
