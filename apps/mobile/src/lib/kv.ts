import { FtKv } from "../../modules/ft-native";

function native() {
  if (!FtKv)
    throw new Error("FtKv is missing: rebuild the app (modules/ft-native)");
  return FtKv;
}

export const kv = {
  getItem: (key: string) => native().getAsync(key),
  setItem: async (key: string, value: string) => native().set(key, value),
  removeItem: async (key: string) => native().remove(key),
  setItemSync: (key: string, value: string) => native().set(key, value),
  removeItemSync: (key: string) => native().remove(key),
};
