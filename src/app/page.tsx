import Link from "next/link";
import { Demo } from "@/components/Demo";
import { data } from "@/mock/data";
import { mockEnabled, selectDemo } from "@/mock/fixtures";

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  if (!mockEnabled(process.env.USE_MOCK_DATA)) {
    return (
      <main className="notice panel">
        <h1>Local demo is off</h1>
        <p>
          Set <code>USE_MOCK_DATA=true</code> in <code>.env.local</code> and restart Next.js to use the
          sample data.
        </p>
        <p>This build has no live catalog, ordering, or payment connections.</p>
      </main>
    );
  }

  const demo = selectDemo(data, params);
  if (!demo) {
    return (
      <main className="notice panel">
        <h1>Unknown truck or pickup hub</h1>
        <p>This combination isn’t available in the selected demo fleet.</p>
        <Link className="primary" href="/">
          Use the default truck
        </Link>
      </main>
    );
  }

  return <Demo key={JSON.stringify(demo.selection)} {...demo} />;
}
