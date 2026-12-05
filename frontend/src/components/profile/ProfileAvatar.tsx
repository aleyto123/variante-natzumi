import Image from "next/image";
import styles from "./ProfileAvatar.module.css";

export function ProfileAvatar({ id, size }: { id?: number | null; size: number }) {
  if (!id || !Number.isInteger(id) || id < 1 || id > 10) return null;

  return <Image
    className={styles.image}
    src={`/avatars/avatar-${id}.png`}
    width={size}
    height={size}
    alt=""
    unoptimized
  />;
}
