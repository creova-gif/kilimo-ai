import { redirect } from 'next/navigation';

// Legacy route kept for inbound links — Mkulima is now CropPalm.
export default function MkulimaRedirect() {
  redirect('/croppalm');
}
