// Components available in every MDX post without an import (passed to <Content components={...} />).
import PlayableEmbed from "./PlayableEmbed.astro";
import BeforeAfter from "./BeforeAfter.astro";
import Video from "./Video.astro";
import Callout from "./Callout.astro";
import Changelog from "./Changelog.astro";

export const mdxComponents = { PlayableEmbed, BeforeAfter, Video, Callout, Changelog };
