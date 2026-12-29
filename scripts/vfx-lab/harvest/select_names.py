"""The short name of a project, as the library shows it."""


def short(config, root):
    parts = root.split("/")
    return config["names"].get(parts[-1], parts[-1])
