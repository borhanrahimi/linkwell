import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import Avatar from "@/components/Avatar";
import Bookmarklet from "@/components/Bookmarklet";
import BottomBar from "@/components/BottomBar";
import SignOutButton from "@/components/SignOutButton";
import DeleteAccount from "@/components/DeleteAccount";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import ImportBookmarks from "@/components/ImportBookmarks";
import PrivateVault from "@/components/PrivateVault";
import VaultExport from "@/components/VaultExport";
import UsernameForm from "@/components/UsernameForm";
import { auth } from "@/lib/auth";
import { countUnlocked, getVault } from "@/lib/data";

export const metadata = { title: "Your account" };

export default async function AccountPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/");
  }
  const { user } = session;
  const [vault, unlocked] = await Promise.all([getVault(user.id), countUnlocked(user.id)]);
  const joined = user.createdAt.toLocaleDateString("en", { month: "long", year: "numeric" });

  return (
    <main className="min-h-screen p-4 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <Header user={user} />

        <div className="mx-auto mt-8 max-w-xl">
          <Link href="/" className="text-sm font-medium text-accent hover:underline">
            ← Your links
          </Link>

          <section aria-labelledby="profile-heading" className="glass mt-3 rounded-2xl p-6">
            <div className="flex items-center gap-4">
              <Avatar name={user.name} image={user.image} size={64} />
              <div className="min-w-0">
                <h1 id="profile-heading" className="truncate text-xl font-semibold text-ink">
                  {user.name}
                </h1>
                <p className="truncate text-sm text-muted">{user.email}</p>
                <p className="text-sm text-muted">Joined {joined}</p>
              </div>
              {/* Phones: the top bar has no room for Sign out, so it's here. */}
              <SignOutButton className="btn-secondary ml-auto shrink-0 md:hidden" />
            </div>

            <div className="mt-6 border-t border-line pt-6">
              <UsernameForm initialUsername={user.username} />
            </div>

            <div className="mt-6 border-t border-line pt-6">
              <h2 className="text-sm font-medium text-ink">Save from anywhere</h2>
              <p className="text-sm text-muted">
                Drag this button to your bookmarks bar. Then click it on any page to save that page to Linkwell.
              </p>
              <Bookmarklet />
            </div>

            <div className="mt-6 border-t border-line pt-6">
              <h2 className="text-sm font-medium text-ink">Export your links</h2>
              <p className="text-sm text-muted">
                Download all your links and folders as a bookmarks file. Every browser and most bookmark apps can
                import it.
              </p>
              {vault ? (
                // Locked links (v2.6): the file is made in the browser.
                <VaultExport record={vault} userId={user.id} />
              ) : (
                // A plain <a>, not <Link>: this downloads a file instead of opening a page.
                <a href="/api/export" download className="btn-secondary mt-3 inline-block">
                  Download bookmarks file
                </a>
              )}
            </div>

            <div className="mt-6 border-t border-line pt-6">
              <h2 className="text-sm font-medium text-ink">Import bookmarks</h2>
              <p className="text-sm text-muted">
                Bring in links from your browser or another bookmark app: export your bookmarks there as a file,
                then choose it here. Their folders become Linkwell folders.
              </p>
              <ImportBookmarks vault={vault ? { record: vault, userId: user.id } : undefined} />
            </div>

            <div id="private-vault" className="mt-6 scroll-mt-4 border-t border-line pt-6">
              <PrivateVault record={vault} userId={user.id} unlocked={unlocked} />
            </div>

            <div className="mt-6 border-t border-line pt-6">
              <DeleteAccount />
            </div>
          </section>
          <Footer />
        </div>
      </div>
      {/* Phones: the same tab bar as the app, so you can always get back. */}
      <BottomBar active="you" accountHref="/account" accountLabel="You" />
      <div aria-hidden="true" className="h-24 md:hidden" />
    </main>
  );
}
