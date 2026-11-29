import type { Job } from "./useDownloads";

const megabytes = (bytes: number) => (bytes / 1048576).toFixed(1);

/** How far one download has come. */
export function Progress({ job }: { job: Job }) {
  const words =
    job.phase === "waiting"
      ? "Waiting for the download before it…"
      : job.phase === "checking"
        ? "Checking the file…"
        : job.phase === "adding"
          ? "Putting it on your shelf…"
          : job.total
            ? `Downloading ${megabytes(job.received)} of ${megabytes(job.total)} MB`
            : `Downloading ${megabytes(job.received)} MB`;
  return (
    <div className="download" role="status">
      <span>{words}</span>
      {job.phase === "fetching" && job.total ? (
        <progress className="stats__bar" max={job.total} value={job.received} />
      ) : (
        <progress className="stats__bar" />
      )}
    </div>
  );
}

export const running = (job: Job) => job.phase !== "done" && job.phase !== "failed";
