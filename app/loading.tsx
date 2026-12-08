import { Container } from "@/components/ui/misc";

/** Skeleton shown while a page's data loads. */
export default function Loading() {
  return (
    <Container className="animate-pulse py-10" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-64 rounded-md bg-neutral-200" />
      <div className="mt-3 h-4 w-96 max-w-full rounded bg-neutral-200" />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
            <div className="aspect-video bg-neutral-200" />
            <div className="space-y-3 p-5">
              <div className="h-4 w-24 rounded bg-neutral-200" />
              <div className="h-5 w-3/4 rounded bg-neutral-200" />
              <div className="h-4 w-full rounded bg-neutral-200" />
            </div>
          </div>
        ))}
      </div>
    </Container>
  );
}
