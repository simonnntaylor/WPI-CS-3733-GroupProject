// The light blue card in the middle of a navy page, used by the simple pages
// (home, log in, register, change password) so they all look the same and
// match the dashboards' colors (SECONDARY / NAVY from app/globals.css).

export default function AuthCard({
  title,
  children,
}: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-NAVY p-10 font-sf">
      <main className="w-full max-w-xl rounded-[32px] bg-SECONDARY px-10 py-8 text-NAVY flex flex-col gap-6">
        {/* Logo, like the one on the dashboards */}
        <div className="text-center">
          <p className="text-[55px] leading-[45px] font-black italic">Donazion</p>
          <p className="text-[15px] font-light tracking-[6px]">one box at a time</p>
        </div>
        <h1 className="text-3xl font-bold text-center">{title}</h1>
        {children}
      </main>
    </div>
  );
}

// Shared styles for the forms inside an AuthCard.
export const labelStyle = "font-semibold";
export const inputStyle = "h-11 px-3 rounded-xl bg-white text-NAVY text-lg";
export const buttonStyle =
  "h-11 px-6 rounded-xl bg-NAVY text-white text-lg font-semibold hover:brightness-125 disabled:opacity-50 cursor-pointer";
