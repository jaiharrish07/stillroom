import { MobileCorner } from "./Nav";
import { WindowScene } from "./scene/WindowScene";

export function PageHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="relative">
      <WindowScene compact>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
          {note && <p className="font-hand text-xl leading-none font-bold">{note}</p>}
        </div>
      </WindowScene>
      <MobileCorner />
    </div>
  );
}
