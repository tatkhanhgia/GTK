// Vị trí vault Obsidian — dùng chung cho content collection và plugin remark.
// Mỗi máy đặt GTK_VAULT trỏ tới vault của mình (PC home: D:\Obsidian\GTK);
// không đặt thì dùng đường dẫn vault trên MacBook.
import path from 'node:path'

export const VAULT = process.env.GTK_VAULT || '/Users/mac/Documents/Obsidian/GTK'
export const KNOWLEDGE_DIR = path.join(VAULT, 'Knowledge')
export const RESOURCES_DIR = path.join(VAULT, 'Resources')
