import { Outlet } from 'react-router';

/** A readable width for pages made of forms and lists, which would stretch on a wide screen. */
export function NarrowPage() {
  return (
    <div className="max-w-5xl px-4 pt-6 pb-12 md:px-7">
      <Outlet />
    </div>
  );
}
