import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { getProfileInitials } from "@/lib/utils";
import { Pencil, Check } from "lucide-react";
import { getBrowserSupabase } from "@/lib/supabase-browser";
function ProfileSettings({
  openProfileModal,
  setOpenProfileModal,
  userName,
  userId,
}: {
  openProfileModal: boolean;
  setOpenProfileModal: (open: boolean) => void;
  userName: string | null;
  userId: string;
}) {
  const [editUserName, setEditUserName] = useState(userName || "");
  const [isEditing, setIsEditing] = useState(false);
  const db = getBrowserSupabase();
  const updateUserName = async (username: string) => {
    const { data, error } = await db
      .from("profiles")
      .update({ username: username })
      .eq("id", userId);
    if (error) {
      console.log(error);
    }
  };
  return (
    <Dialog open={openProfileModal} onOpenChange={setOpenProfileModal}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Profile Settings</DialogTitle>
          <DialogDescription>
            Change your profile information at any time.
          </DialogDescription>
        </DialogHeader>
        <div>
          <div className="flex items-center gap-2">
            <Avatar className="size-8">
              <AvatarImage src={""} alt={""} />
              <AvatarFallback>
                {getProfileInitials(userName || "")}
              </AvatarFallback>
            </Avatar>
            {isEditing ? (
              <Input
                value={editUserName}
                onChange={(e) => setEditUserName(e.target.value)}
              />
            ) : (
              <h3>{userName}</h3>
            )}

            {isEditing ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  updateUserName(editUserName);
                }}
              >
                <Check className="size-4" />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsEditing(!isEditing);
                  setEditUserName(userName || "");
                }}
              >
                <Pencil className="size-4" />
              </Button>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setOpenProfileModal(false);
              setIsEditing(false);
            }}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export default ProfileSettings;
