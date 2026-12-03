{
  pkgs,
  config,
  ...
}:

let
  root = config.devenv.root;
in
{
  # Runtime state (the vendored Umwelten checkout, the habitat's SQLite, the
  # browser profile) lives in var/, which git ignores.
  env = {
    BROWSER_HABITAT_ROOT = root;
    BROWSER_HABITAT_STATE_DIR = "${root}/var";
    # The agent runs Umwelten's TypeScript sources from a checkout at this
    # commit, as the Engineering Agent does; see scripts/umwelten-vendor.
    UMWELTEN_REV = "7ca407c341a772272d36a88da84516f2032b94bd";

    # Ports. Only the chat page and the noVNC page are meant to be opened by
    # people; CDP and VNC stay on loopback and are never put behind a portal.
    CHAT_PORT = "7700";
    BROWSER_AGENT_PORT = "7702";
    DEMO_SITE_PORT = "7710";
    DESKTOP_PORT = "6080";
    VNC_PORT = "5900";
    CDP_PORT = "9222";
    DESKTOP_DISPLAY = ":99";
    DESKTOP_SIZE = "1280x800";

    # Live models go through the Mycel Exchange (MYCEL_API_KEY from the
    # environment). Computer use needs one whose catalog entry has image-input.
    MYCEL_URL = "https://mycel.thefocus.ai";

    FONTCONFIG_FILE = "${pkgs.makeFontsConf { fontDirectories = [ pkgs.noto-fonts pkgs.dejavu_fonts ]; }}";
  };

  packages = [
    pkgs.git
    pkgs.jq
    pkgs.curl
    # The virtual desktop: Xvfb display, a window manager, a headed Chromium
    # driven over CDP, and x11vnc + noVNC so a person can watch in a browser.
    pkgs.xorg.xvfb
    pkgs.xorg.xdpyinfo
    pkgs.openbox
    pkgs.chromium
    pkgs.x11vnc
    pkgs.novnc
    # Computer use: mouse and keyboard on the display, and screen captures.
    pkgs.xdotool
    pkgs.imagemagick
    pkgs.noto-fonts
    pkgs.dejavu_fonts
  ];

  # Umwelten (Pi Durable, DurableAgent) requires Node >= 22.19 and pins 24.
  languages.javascript = {
    enable = true;
    package = pkgs.nodejs_24;
    pnpm = {
      enable = true;
      install.enable = true;
    };
  };

  enterShell = ''
    export PATH="${root}/scripts:$PATH"
  '';

  processes = {
    # Xvfb → openbox → Chromium (CDP on 127.0.0.1) → x11vnc → noVNC on :6080.
    desktop = {
      exec = "${root}/scripts/desktop";
      start.enable = !config.devenv.isTesting;
    };
    # A small local app for the agent to operate.
    demo-site = {
      exec = "${root}/scripts/demo-site";
      start.enable = !config.devenv.isTesting;
    };
    # The browser-use DurableAgent: Workbench Shell (/shell/), host API, A2A, and the browser tools.
    agent = {
      exec = "${root}/scripts/agent";
      start.enable = !config.devenv.isTesting;
    };
    # Umwelten's standalone chat page, pointed at the agent (which also serves /shell/).
    chat = {
      exec = "${root}/scripts/chat";
      start.enable = !config.devenv.isTesting;
    };
  };

  tasks."browser-habitat:vendor" = {
    exec = "${root}/scripts/umwelten-vendor";
    before = [ "devenv:enterShell" "devenv:enterTest" ];
  };

  # `devenv test`: starts its own Xvfb + Chromium on a free display and CDP
  # port, and runs the browser drills with the offline (faux) model.
  tasks."browser-habitat:smoke" = {
    exec = ''
      export PATH="${root}/scripts:$PATH"
      cd ${root}
      smoke
    '';
    after = [ "browser-habitat:vendor" ];
    before = [ "devenv:enterTest" ];
  };
}
