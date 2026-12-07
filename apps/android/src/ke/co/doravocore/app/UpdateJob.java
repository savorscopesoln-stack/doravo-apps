package ke.co.doravocore.app;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Installs a downloaded update after the person has left the app (update 30). */
public class UpdateJob extends JobService {
    @Override
    public boolean onStartJob(final JobParameters params) {
        if (MainActivity.foreground || Updater.ready(this) == null || !Updater.canInstallSilently(this)) return false;
        if (Updater.onBusyPage(this)) return false;   // an exam or quiz was open: wait until the app is next left on another page
        new Thread(new Runnable() { public void run() {
            Updater.install(UpdateJob.this, false);
            jobFinished(params, false);
        }}).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) { return false; }
}
