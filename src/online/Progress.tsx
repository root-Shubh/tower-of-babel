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
          : job.received === 0
            ? "Connecting to the library…"
            : job.total
              ? `Downloading ${megabytes(job.received)} of ${megabytes(job.total)} MB · ${Math.min(100, Math.round((job.received / job.total) * 100))}%`
              : `Downloading ${megabytes(job.received)} MB`;
  return (
    <div className="download" role="status">
      <span>{words}</span>
      {job.phase === "fetching" && job.total && job.received > 0 ? (
        <progress className="stats__bar" max={job.total} value={job.received} />
      ) : (
        <progress className="stats__bar" />
      )}
    </div>
  );
}

export const running = (job: Job) => job.phase !== "done" && job.phase !== "failed";
