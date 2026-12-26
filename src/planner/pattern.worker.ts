self.onmessage = ({ data }) => {
  try {
    self.postMessage(
      new RegExp("^(?:" + data.pattern + ")$", "v").test(data.value),
    );
  } catch {
    self.postMessage(false);
  }
};
