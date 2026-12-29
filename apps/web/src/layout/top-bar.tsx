/** The strip at the top of a main page, which stays in view while the page scrolls. */
export function TopBar({ title }: { title: string }) {
  return (
    <header className="sticky top-(--app-top-offset) z-10 flex min-h-14 items-center bg-page/90 px-4 backdrop-blur-sm md:px-7">
      <h1 className="font-semibold text-lg">{title}</h1>
    </header>
  );
}
