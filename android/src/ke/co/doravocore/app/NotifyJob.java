package ke.co.doravocore.app;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** The background look for new school notifications, every 15 minutes while signed in (apps 1.4.0). */
public class NotifyJob extends JobService {
    @Override
    public boolean onStartJob(final JobParameters params) {
        if (!Notifier.active(this)) return false;
        new Thread(new Runnable() { public void run() {
            Notifier.poll(NotifyJob.this);
            jobFinished(params, false);
        }}).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) { return true; }   // stopped early: try again later
}
