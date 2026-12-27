"use client";

import Link from "next/link";
import { Menu, Podcast, Clapperboard, Drama, User, Search } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuthUserId } from "@/lib/use-auth";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import ProfileSettings from "@/app/components/ProfileSettings";

export function Nav() {
  const pathname = usePathname();
  const userId = useAuthUserId();
  const [userName, setUserName] = useState<string | null>(null);
  const [openProfileModal, setOpenProfileModal] = useState(false);
  const supabase = getBrowserSupabase();
  // https://devtrium.com/posts/async-functions-useeffect check bottom for info on race condition and why we use ignore flag
  useEffect(() => {
    let ignore = false;
    const getUserName = async () => {
      if (userId) {
        const { data, error } = await supabase
          .from("profiles")
          .select("username")
          .eq("id", userId)
          .single();
        if (error) {
          console.error(error);
        }
        if (!ignore) {
          setUserName(data.username);
        }
      }
    };
    getUserName().catch(console.error);
    return () => {
      ignore = true;
    };
  }, [userId, supabase]);

  return (
    <nav className=" sticky top-0 z-49 py-2 backdrop-blur-lg text-sm bg-linear-to-r from-blue-500/80 to-blue-800/80 text-white">
      <div className="container mx-auto flex items-center justify-between">
        <div className="px-2">
          <Link href="/">Bodega Chat</Link>
        </div>
        <div className="hidden gap-x-1 sm:flex">
          <div
            className={`flex items-center gap-x-2 hover:bg-slate-800 rounded-md px-2 py-1 ${pathname.includes("search") ? "bg-slate-800 text-sky-400" : ""}`}
          >
            <Search />
            <Link href="/search">Search</Link>
          </div>
          <div
            className={`flex items-center gap-x-2 hover:bg-slate-800 rounded-md px-2 py-1 ${pathname.includes("episodes") ? "bg-slate-800 text-sky-400" : ""}`}
          >
            <Podcast />
            <Link href="/episodes">Episodes</Link>
          </div>
          <div
            className={`flex items-center gap-x-2 hover:bg-slate-800 rounded-md px-2 py-1 ${pathname.includes("characters") ? "bg-slate-800 text-sky-400" : ""}`}
          >
            {" "}
            <Clapperboard />
            <Link href="/characters">Characters</Link>
          </div>
          <div
            className={`flex items-center gap-x-2 hover:bg-slate-800 rounded-md px-2 py-1 ${pathname.includes("akas") ? "bg-slate-800 text-sky-400" : ""}`}
          >
            {" "}
            <Drama />
            <Link href="/akas">Akas</Link>
          </div>
        </div>
        <div className="flex gap-x-2 items-center">
          <Button
            className="flex items-center gap-x-1 hover:text-slate-400 bg-transparent hover:bg-transparent"
            onClick={() => setOpenProfileModal(true)}
          >
            <User />
            <p>{userName || "Login"}</p>
          </Button>
          <ProfileSettings
            openProfileModal={openProfileModal}
            setOpenProfileModal={setOpenProfileModal}
            userName={userName}
            userId={userId}
          />
          <div className="flex items-center sm:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost">
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader />
                <div className="flex flex-col items-start gap-y-2 px-2">
                  <span
                    className={`flex items-center gap-2 p-2 active:bg-slate-800 w-full rounded-md font-semibold ${pathname.includes("/episodes") ? "bg-slate-800 text-sky-400" : ""}`}
                  >
                    <Podcast />
                    <Link href="/episodes" className="text-sm">
                      Episodes
                    </Link>
                  </span>
                  <span
                    className={`flex items-center gap-2 p-2 active:bg-slate-800 w-full rounded-md font-semibold ${pathname.includes("/skits") ? "bg-slate-800" : ""}`}
                  >
                    <Clapperboard />
                    <Link href="/skits" className="text-sm">
                      Skits
                    </Link>
                  </span>
                  <span
                    className={`flex items-center gap-2 p-2 active:bg-slate-800 w-full rounded-md font-semibold ${pathname.includes("/characters") ? "bg-slate-800" : ""}`}
                  >
                    <Drama />
                    <Link href="/characters" className="text-sm">
                      Characters
                    </Link>
                  </span>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </nav>
  );
}
