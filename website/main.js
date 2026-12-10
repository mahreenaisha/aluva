if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.querySelectorAll("video[autoplay]").forEach((video) => {
    video.removeAttribute("autoplay");
    video.pause();
  });
}

const playButtons = document.querySelectorAll("[data-play]");

playButtons.forEach((button) => {
  button.addEventListener("click", async () => {
    const video = document.getElementById(button.dataset.play);
    if (!video) return;
    button.hidden = true;
    video.controls = true;
    video.muted = false;
    try {
      await video.play();
    } catch {
      video.muted = true;
      await video.play();
    }
  });
});

document.querySelectorAll(".accordion .item button").forEach((button) => {
  button.addEventListener("click", () => {
    const item = button.parentElement;
    const open = item.classList.contains("open");
    item.parentElement.querySelectorAll(".item").forEach((other) => {
      other.classList.remove("open");
      other.querySelector("button").setAttribute("aria-expanded", "false");
    });
    if (!open) {
      item.classList.add("open");
      button.setAttribute("aria-expanded", "true");
    }
  });
});
