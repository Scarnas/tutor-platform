import { getTranslations } from "next-intl/server";
import { LoadingRegion, Skeleton, SkeletonText } from "./skeleton";

/** The loading state of a page: a heading block and list rows shaped like the real layout. */
export async function PageSkeleton({ rows = 4 }: { rows?: number }) {
  const t = await getTranslations("common");
  return (
    <LoadingRegion label={t("loading")}>
      <div className="pt-10 md:pt-14">
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="mt-4 h-5 w-96 max-w-full" />
      </div>
      <div className="border-line mt-12 border-t">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="border-line grid grid-cols-1 gap-4 border-b py-5 sm:grid-cols-[16rem_1fr]"
          >
            <Skeleton className="h-5 w-40" />
            <SkeletonText lines={2} />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
