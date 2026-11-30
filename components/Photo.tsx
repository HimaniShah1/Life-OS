import { getImageMap } from "@/lib/server/data";
import ChangeImage, { type ImageTarget } from "./ChangeImage";

/**
 * A picture that points at an image row, never a file. With no image, or no file yet, it is a flat tile with a label.
 * `change` adds the crop-and-save control and says where a brand new image should be attached.
 */
export default async function Photo({
  id,
  label = "",
  className = "",
  change,
  changeImageId,
  aspect = "portrait",
  shape,
  compact = false,
}: {
  id: number | null;
  label?: string;
  className?: string;
  change?: ImageTarget;
  /** The image the Change button replaces. Defaults to the one shown; a goal passes its own, which may be none. */
  changeImageId?: number | null;
  aspect?: "portrait" | "landscape" | "square";
  /** The shape this spot shows. Its own framing is used when the image has one, so each shape looks as it was set. */
  shape?: "portrait" | "landscape" | "square";
  compact?: boolean;
}) {
  const info = id != null ? (await getImageMap()).get(id) : undefined;
  const name = label || info?.name || "";
  return (
    <div className={`relative overflow-hidden bg-border ${className}`}>
      {info?.hasFile ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${info.url}?${shape ? `shape=${shape}&` : ""}v=${encodeURIComponent(info.updatedAt)}`} alt={name} loading="lazy" className="h-full w-full object-cover object-[center_30%]" />
      ) : (
        <div className="flex h-full w-full items-center justify-center overflow-hidden break-words p-1 text-center text-[10px] font-medium leading-tight text-muted sm:text-xs">{name}</div>
      )}
      {change && <ChangeImage imageId={changeImageId === undefined ? id : changeImageId} name={name || "Image"} target={change} defaultAspect={shape ?? info?.aspect ?? aspect} compact={compact} />}
    </div>
  );
}
