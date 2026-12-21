import { redirect } from 'next/navigation';

// Legacy route kept for inbound links — Ushirika is now FarmMantle.
export default function UshirikaRedirect() {
  redirect('/farmmantle');
}
