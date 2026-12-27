module.exports = () => {
  let activatedAt;

  return {
    async tick({ device, now }) {
      const active = device.props?.forceRead("Activate") === 1;
      if (!active) {
        activatedAt = undefined;
        return;
      }

      activatedAt ??= now;
      if (now - activatedAt >= 10_000) {
        device.props?.forceWrite("Activate", 0);
        activatedAt = undefined;
      }
    },
  };
};
