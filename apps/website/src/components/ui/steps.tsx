import type { ReactNode } from 'react';

/** A numbered list, its figures in teal circles (the prototype's `.dl-steps`): the download pages' steps. */
export function Steps({ children }: { children: ReactNode }) {
  return (
    <ol className="m-0 flex list-none flex-col gap-3.5 p-0 [counter-reset:step] [&>li]:relative [&>li]:min-h-[30px] [&>li]:ps-[42px] [&>li]:[counter-increment:step] [&>li]:before:absolute [&>li]:before:start-0 [&>li]:before:top-0 [&>li]:before:grid [&>li]:before:size-[30px] [&>li]:before:place-items-center [&>li]:before:rounded-full [&>li]:before:bg-brand-100 [&>li]:before:text-[14px] [&>li]:before:font-semibold [&>li]:before:text-brand-800 [&>li]:before:content-[counter(step)]">
      {children}
    </ol>
  );
}
