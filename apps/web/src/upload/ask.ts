// "Add" in the bar at the bottom of a phone (STORY-133): the bar stands on pages that have no upload flow of their own, so the press is kept until the page with the flow is there. In memory, and used once.
import { navigate, routeOf } from '../router.ts';

const ASK = 'fhr:add-report';
const HOSTS = new Set(['home', 'reports', 'trends']);
let asked = false;

/** Opens "Add a report" here, or on Reports when this page cannot. */
export function askToAdd(): void {
  asked = true;
  if (HOSTS.has(routeOf(location.pathname))) window.dispatchEvent(new Event(ASK)); else navigate('/reports');
}
export function takeAsk(): boolean { const was = asked; asked = false; return was; }
export function onAsk(f: () => void): () => void { window.addEventListener(ASK, f); return () => window.removeEventListener(ASK, f); }
