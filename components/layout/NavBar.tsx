import Link from "next/link";
export default function NavBar() {
  return (
    <nav className="flex justify-between m-[3rem] font-serif">
      <h1>
        <Link href="/">q-trace</Link>
      </h1>
      <div className="flex justify-between gap-[1rem]">
        <h3>
          <Link href="/upload">Upload</Link>
        </h3>
        <h3>
          <Link href="/qr-code">Library</Link>
        </h3>
      </div>
    </nav>
  );
}
