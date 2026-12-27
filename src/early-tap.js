// A tap can land on the first frame before the app is ready. index.html notes
// which control it was. Once the app has replaced the frame, that control acts.
export function answerEarlyTap(root) {
  const id = root.dataset.tapped
  delete root.dataset.tapped
  delete root.dataset.firstFrame
  if (id) document.getElementById(id)?.click()
  return id
}
