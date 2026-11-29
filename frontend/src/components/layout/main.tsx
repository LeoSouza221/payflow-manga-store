import { Outlet } from "react-router-dom";

export function Main() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-10 sm:px-6">
      <Outlet />
    </main>
  );
}
