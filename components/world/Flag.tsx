/* eslint-disable @next/next/no-img-element */
import { flagOf, type PlaceId } from "./map";

export const Flag = ({ id, className = "h-3.5 w-5" }: { id: PlaceId; className?: string }) => <img src={flagOf(id)} alt="" className={`${className} rounded-[3px] object-cover shadow-[0_0_0_1px_rgba(0,0,0,0.12)]`} />;
