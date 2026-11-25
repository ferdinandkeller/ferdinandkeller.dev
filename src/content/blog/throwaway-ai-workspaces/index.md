---
title: "Throwaway AI Workspaces"
description: "Coding agents let you work on several features at once. A shell function that spins up a disposable Jujutsu workspace for each of them."
pubDate: 2026-04-29
tags: ["workspace", "ai", "jujutsu", "worktree"]
mediumUrl: "https://ferdinandkeller.medium.com/throwaway-ai-workspaces-39f7889cadc5"
cover: "./cover.jpg"
coverAlt: ""
coverCaption: "Photo by [Google DeepMind](https://unsplash.com/@googledeepmind?utm_source=medium&utm_medium=referral) on [Unsplash](https://unsplash.com?utm_source=medium&utm_medium=referral)"
---

[Jujutsu](https://github.com/jj-vcs/jj) is a fabulous piece of software, managing to one-up git, fixing everything you didn’t even know was broken. If you never checked it out, I beg you to give it a try, it will change your life.

That aside, one of the workflows I find myself constantly using recently is creating workspaces (worktrees in git own language). The idea is simple: another directory on your disk, linked to the same local repo. Any change you commit in one folder appears in the other’s history.

In git, this lets you work on multiple features without those pesky “WIP” commits or frantic stashing before switching context.

But since jujutsu greatly improves on that, switching between revisions is trivial even without workspaces, so you don’t strictly *need* them for context switching. And since I am only but one human, I never needed more than one window at a time, as I can’t split myself apart …

**… except that we now have AI at our disposal 🙃**

## The impact of AI

AI breaks at least one of my previous assumptions: I **CAN** now split myself, and work on multiple features at the same time.

I can start a coding agent (like my beloved [Pi](https://pi.dev/), or Claude Code, or whatever else you fancy) and ask it to implement a feature, and then start a new agent and ask it to implement another feature, and again, and again.

The problem is that in practice, if you don’t want them to step on each other’s toes, they each require their own, on-disk, working copy of the repo. And it quickly becomes a hell to manage.

Workspaces, which I thought belonged to the closet, are back !

## Manual friction

The jj workspace command is absolutely great, but it does require a little bit of wiring, and requires you to manually perform quite a few steps to use it properly:

-   create a dedicated folder
-   make sure it doesn’t conflict with the existing one
-   make sure to clean-it-up once you are done
-   you need to cd-in and cd-out of it
-   the command is a bit lengthy and clunky

## How to automate temporary workspaces

Here is my solution to those pain points:

-   the new jj workspace is automatically created in the /tmp folder to not clutter other important spaces
-   you *can* provide a name to the workspace, improving identification
-   you *can* provide a specific revision to branch off
-   the workspace is automatically wired in your jj repo, no need for any additional command
-   once you are done and exit the shell, the workspace automatically gets scrapped, no manual cleanup
-   any in-progress change you might have is kept in the history, so no matter what nothing is ever lost (even in the case of an accidental exit)

You simply have to run jjw and BAM, new workspace ! Or jjw feature-x. Or jjw feature-y abcd with a revision id. Easy as breathing, no cleanup.

```zsh
jjw() {
    # important to do it in two steps else local will
    # catch the return code and always returns 0
    # we want the root of the "default" workspace so
    # that the command also works if you are running it while
    # already inside a workspace
    local repo_root
    repo_root="$(jj workspace root --name=default)" || return
    # compute various required variables
    local repo_name="$(basename "$repo_root")"
    local workspace_name="${1:-"$repo_name"}"
    local workspace_path="/tmp/jj/${repo_name}-${workspace_name}"

    # if workspace folder already exists, add a random sequence after its name
    if [[ -d "$workspace_path" ]]; then
        local rand=$((RANDOM % 10000))
        workspace_name="${workspace_name}-$(printf '%04d' $rand)"
        workspace_path="/tmp/jj/${repo_name}-${workspace_name}"
    fi

    # create root tmp jj folder if needed
    mkdir -p /tmp/jj
    # create workspace
    local revision="${2:-@-}"
    jj workspace add --name "$workspace_name" --revision "$revision" "$workspace_path" || return

    # mise trust workspace if required
    if [[ -f "$workspace_path/mise.toml" ]]; then
        mise trust "$workspace_path/mise.toml"
    fi

    # we wrap those last commands using () to make it clear when the trap
    # command must be executed
    (
        # we first jj status to make sure all modifications are saved in the
        # history (any jj command snapshots a copy, status just does nothing)
        trap '
            jj --repository '"$workspace_path"' status > /dev/null 2>&1
            jj --repository '"$repo_root"' workspace forget '"$workspace_name"' 2>/dev/null
            rm -rf '"$workspace_path"'
        ' EXIT
        
        cd "$workspace_path" || exit 1
        $SHELL -i

        # because this is a subshell, once exited you go back to where you
        # were originally, so no need to cd back to previous folder
    )
}
```

*Note that I use* [*mise-en-place*](https://mise.jdx.dev/) *a lot so I included it in my script, but you can adapt it to your exact needs.*

**And done !** Drop that in your .zshrc and you are good to go.
