# Daily Facebook schedule

Posts approved product Reels to the Facebook page at fixed times every day, run by Windows Task Scheduler
(folder `\ShopeePipeline\`). Times are Vietnam time (the PC's clock).

| When | Task | What happens |
|---|---|---|
| 05:30 | `Prepare` | `claude -p "/shopee-pipeline count=<today's slots> until=video"` grabs products and makes the videos. Then one Telegram approval request lists every ready video. It stays open until 15 min before the first slot. |
| each slot | `Slot-HHMM` | If HH:MM is a post time today, posts the next **approved** video with the `facebook_poster` agent. A failed post is reported on Telegram and never retried automatically. |
| 23:00 | `Summary` | Sends the day's report (posted links, skipped, failed) to Telegram. |

- **Plan:** `schedule.json`. `weekday` and `weekend` list today's post times; `task_times` lists every time that has a task.
  To post more (the ramp-up plan: 4 then 5 on weekdays, 5–6 then 7 at weekends), edit `weekday`/`weekend`.
  A new time that isn't in `task_times` needs adding there, then rerun the installer.
- **Install or update:** `powershell -NoProfile -ExecutionPolicy Bypass -File scheduler\install_tasks.ps1`
- **Stop everything:** same command with `-Remove`, or disable the tasks in Task Scheduler.
- **Run by hand:** `bash scheduler/run.sh prepare | slot HH:MM | summary`
- **State and logs:** `data/schedule/<date>.approval.json`, `<date>.state.json`, `logs/<date>.log`.

Needs: the PC on and the user logged in (Chrome runs on the desktop), the automation Chrome logged in to Shopee and
Facebook, and Telegram set up (`.env`). Claude runs unattended with `--permission-mode auto` and the pipeline's tools
allowed up front, since nobody is there to answer permission prompts.
