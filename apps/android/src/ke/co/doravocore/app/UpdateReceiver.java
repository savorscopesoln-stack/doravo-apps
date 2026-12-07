package ke.co.doravocore.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** The result of an update install (update 30). */
public class UpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if (!Updater.ACTION_STATUS.equals(intent.getAction())) return;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        switch (status) {
            case PackageInstaller.STATUS_PENDING_USER_ACTION: {
                // Android wants a tap (Android 7-11, or it decided so). Only show it while the person is in the app;
                // otherwise MainActivity shows the Update Doravo step next time it opens.
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null && MainActivity.foreground) {
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { c.startActivity(confirm); } catch (Exception e) { Updater.failed(c, "confirm: " + e.getMessage()); }
                }
                break;
            }
            case PackageInstaller.STATUS_SUCCESS:
                Updater.clear(c);   // normally the process has already been replaced by the new version
                break;
            case PackageInstaller.STATUS_FAILURE_ABORTED:   // the person pressed Cancel: ask again next time, not a fault
                MainActivity.updateCancelled = true;
                break;
            default:
                Updater.failed(c, intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
                if (status == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE || status == PackageInstaller.STATUS_FAILURE_INVALID) Updater.clear(c);
        }
        MainActivity.refreshUpdateGate();
    }
}
