export const mediaUrl = (hash: string, preview = true) =>
  `room://media/${hash}?preview=${preview ? "1" : "0"}`;
