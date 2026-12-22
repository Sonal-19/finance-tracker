import { Alert } from "react-native";

import { api, call } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { UPI_ID } from "@/lib/links";
import { wipeLocal } from "@/lib/local";
import { useDeleteMyAccount } from "@/lib/manage";
import { PHONE } from "@/lib/platform";
import { promptText } from "@/lib/prompt";
import { useMe } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { confirmWithSocial } from "@/lib/social";

/** Settings' account actions: sign out, delete, UPI ID, erase device data. */
export function useAccountActions() {
  const me = useMe();
  const signOut = useSession((s) => s.signOut);
  const leaveGuest = useSession((s) => s.leaveGuest);
  const deleteMe = useDeleteMyAccount();

  const logout = () => {
    haptic("warning");
    Alert.alert("Sign out?", undefined, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          // Revoke on the server too; sign out locally even if it fails.
          await api.auth.logout.post().catch(() => {});
          await signOut();
        },
      },
    ]);
  };

  const afterDelete = async () => {
    haptic("success");
    await signOut();
  };

  const deleteWithSocial = async () => {
    try {
      const social = await confirmWithSocial();
      if (social) deleteMe.mutate({ social }, { onSuccess: afterDelete });
    } catch (e) {
      haptic("error");
      Alert.alert("Couldn't delete your account", (e as Error).message);
    }
  };

  // App Store 5.1.1(v) / Play: deleting the account must be possible here.
  const deleteAccount = () => {
    haptic("warning");
    Alert.alert(
      "Delete your account?",
      "Every transaction, split, book, attachment and setting is deleted for good. People you split with keep their own records. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () => {
            // Signed up with Apple or Google: they confirm it instead.
            if (me.data?.hasPassword === false) return void deleteWithSocial();
            promptText({
              title: "Enter your password",
              message: "To confirm it's you.",
              submitLabel: "Delete account",
              destructive: true,
              secure: true,
              onSubmit: (password) => {
                if (!password) return;
                deleteMe.mutate({ password }, { onSuccess: afterDelete });
              },
            });
          },
        },
      ],
    );
  };

  const editUpi = () => {
    haptic("tap");
    promptText({
      title: "Your UPI ID",
      message:
        "Shown to people you chat with as a QR code to scan and an ID to copy, and filled in on new share links. Leave empty to hide it.",
      submitLabel: "Save",
      initial: me.data?.upiId ?? "",
      keyboardType: "email-address",
      onSubmit: async (value) => {
        const upiId = value.trim();
        if (upiId && !UPI_ID.test(upiId)) {
          haptic("error");
          Alert.alert(
            "That doesn't look like a UPI ID",
            "It looks like name@bank.",
          );
          return;
        }
        try {
          await call(api.profile.patch({ upiId: upiId || null }));
          haptic("success");
          void me.refetch();
        } catch (e) {
          haptic("error");
          Alert.alert("Couldn't save", (e as Error).message);
        }
      },
    });
  };

  const eraseDevice = () => {
    haptic("warning");
    Alert.alert(
      `Erase everything on this ${PHONE}?`,
      "Every entry, budget and category you added without an account is deleted. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Erase",
          style: "destructive",
          onPress: () => {
            wipeLocal();
            leaveGuest();
            haptic("success");
          },
        },
      ],
    );
  };

  return {
    logout,
    deleteAccount,
    deleting: deleteMe.isPending,
    editUpi,
    eraseDevice,
  };
}
