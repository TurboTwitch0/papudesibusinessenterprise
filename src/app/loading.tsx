export default function Loading() {
  return (
    <main className="loading-shell" aria-busy="true" aria-label="Loading fleet and parts">
      <div className="loading-truck loading-block" />
      <div className="loading-parts">
        {["oil", "pads", "air", "light"].map((item) => (
          <div key={item} className="loading-block" />
        ))}
      </div>
      <div className="loading-chat loading-block" />
    </main>
  );
}
