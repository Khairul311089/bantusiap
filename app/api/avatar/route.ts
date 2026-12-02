import { readAvatar, writeAvatar } from '../../../lib/avatar';
import { runtimeBindings } from '../../../lib/runtime-env';
import { Service } from '../../../lib/service';
import { currentUser } from '../../../lib/supabase-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return readAvatar(req, new Service(runtimeBindings()));
}
export async function POST(req: Request) {
  return writeAvatar(req, new Service(runtimeBindings()), currentUser);
}
export async function DELETE(req: Request) {
  return writeAvatar(req, new Service(runtimeBindings()), currentUser);
}
