export async function encodeEvidence(file: File) {
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.onerror = () => reject(new Error("Berkas bukti tidak dapat dibaca."));
    reader.readAsDataURL(file);
  });
  return { name: file.name, content };
}
