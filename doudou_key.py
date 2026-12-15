"""Per-user Windows DPAPI storage. Run directly to replace or remove the key."""
import ctypes as c
from ctypes import wintypes as w
import os
from pathlib import Path
import re
import tempfile


FILE = Path(os.environ["LOCALAPPDATA"]) / "HanziKid" / "private" / "chat.dpapi"


class Blob(c.Structure):
    _fields_ = [("size", w.DWORD), ("data", c.c_void_p)]


def _crypt(raw, protect):
    src, dst = Blob(len(raw), c.cast(c.c_char_p(raw), c.c_void_p)), Blob()
    lib = c.WinDLL("crypt32", use_last_error=True)
    fn = lib.CryptProtectData if protect else lib.CryptUnprotectData
    fn.argtypes = [c.POINTER(Blob), c.c_void_p, c.c_void_p, c.c_void_p,
                   c.c_void_p, w.DWORD, c.POINTER(Blob)]
    fn.restype = w.BOOL
    if not fn(c.byref(src), None, None, None, None, 1, c.byref(dst)):
        raise c.WinError(c.get_last_error())
    try:
        return c.string_at(dst.data, dst.size)
    finally:
        c.memset(dst.data, 0, dst.size)
        c.windll.kernel32.LocalFree(c.c_void_p(dst.data))


def valid(key):
    return bool(re.fullmatch(r"sk-[A-Za-z0-9_-]{20,160}", key))


def save(key):
    key = key.strip()
    if not valid(key):
        raise ValueError("Invalid key format")
    encrypted = _crypt(key.encode("ascii"), True)
    if _crypt(encrypted, False) != key.encode("ascii"):
        raise ValueError("Storage unavailable")
    FILE.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=FILE.parent, delete=False) as out:
        out.write(encrypted)
    Path(out.name).replace(FILE)


def read():
    try:
        key = _crypt(FILE.read_bytes(), False).decode("ascii")
        return key if valid(key) else ""
    except (OSError, ValueError):
        return ""


def setup():
    import tkinter as tk
    from tkinter import messagebox
    win = tk.Tk()
    win.title("豆豆 · 家长设置")
    win.resizable(False, False)
    msg = ("输入新的 DeepSeek API 密钥，已有密钥不会显示。\n"
           "仅用此 Windows 账户加密保存。聊天文字将发给 DeepSeek，\n"
           "麦克风录音与声音比对只在本机处理。移除密钥可恢复本地模式。")
    tk.Label(win, text=msg, justify="left", padx=22, pady=18).pack()
    field = tk.Entry(win, show="●", width=46, exportselection=False)
    field.pack(padx=20)
    field.focus_set()

    def apply():
        try:
            save(field.get())
        except (ValueError, OSError):
            messagebox.showerror("未保存", "请检查密钥格式和本机保存权限。")
            return
        field.delete(0, "end")
        messagebox.showinfo("豆豆", "密钥已加密保存，下次对话生效。")
        win.destroy()

    def remove():
        if messagebox.askyesno("豆豆", "移除本机密钥并停用云端聊天？"):
            FILE.unlink(missing_ok=True)
            win.destroy()

    tk.Button(win, text="加密保存", width=14, command=apply).pack(side="right", padx=20, pady=18)
    tk.Button(win, text="移除密钥", command=remove).pack(side="left", padx=20)
    win.bind("<Return>", lambda _: apply())
    win.mainloop()


if __name__ == "__main__":
    setup()
