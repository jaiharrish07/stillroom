import { App } from "@/components/App";
import { VIEWS } from "@/lib/views";

/**
 * Every view is the same static shell; the browser picks what to show from the URL.
 * That lets the service worker answer any address offline with one cached page.
 */
export const dynamicParams = false;
export const generateStaticParams = () => VIEWS.map((view) => ({ view: view === "desk" ? [] : [view] }));

export default function Page() {
  return <App />;
}
