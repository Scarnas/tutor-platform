import { notFound } from "next/navigation";

/**
 * Catches every URL no other route matches, so an unknown address gets the localised
 * not-found page (and a 404 status) instead of the framework's default one.
 */
export default function CatchAllPage() {
  notFound();
}
