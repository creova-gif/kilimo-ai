import { redirect } from 'next/navigation';

// Legacy route kept for inbound links — Mkulima is now RillField.
export default function MkulimaRedirect() {
  redirect('/rillfield');
}
