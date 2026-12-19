import pytest

from app.agent.code_guard import REPLACED_NOTE, CodeBlockFilter, CodeTooLong, count_code_lines


async def run(pieces, max_lines=None, replace=False):
    out = []

    async def emit(text):
        out.append(text)

    guard = CodeBlockFilter(emit, max_lines=max_lines, replace=replace)
    for p in pieces:
        await guard.feed(p)
    await guard.close()
    return "".join(out)


async def test_plain_text_passes_through():
    assert await run(["Hello ", "Programmer"]) == "Hello Programmer"


async def test_short_block_passes_in_lesson():
    text = "Try:\n```\nset trips to 0\n```\nThen run."
    assert await run([text], max_lines=2) == text


async def test_long_block_rejected_in_lesson():
    with pytest.raises(CodeTooLong):
        await run(["See:\n```reboot\na\nb\nc\n```"], max_lines=2)


async def test_long_block_allowed_outside_lesson():
    text = "```\na\nb\nc\n```"
    assert await run([text]) == text


async def test_fence_split_across_chunks_is_still_caught():
    with pytest.raises(CodeTooLong):
        await run(["See: `", "``\na\nb", "\nc\n`", "``"], max_lines=2)


async def test_text_before_block_is_sent_before_the_check():
    out = []

    async def emit(text):
        out.append(text)

    guard = CodeBlockFilter(emit, max_lines=2)
    await guard.feed("Look at line 3.\n```\na\n")
    assert out == ["Look at line 3.\n"]  # the block is held, not sent


async def test_replace_mode_swaps_block_for_note():
    assert await run(["Hi\n```\na\nb\nc\n```"], max_lines=2, replace=True) == "Hi\n" + REPLACED_NOTE


async def test_unterminated_block_is_checked_at_end():
    with pytest.raises(CodeTooLong):
        await run(["```\na\nb\nc"], max_lines=2)


async def test_inline_code_is_not_a_block():
    assert await run(["Use `say trips` here"], max_lines=2) == "Use `say trips` here"


async def test_limit_counts_all_blocks_in_reply():
    with pytest.raises(CodeTooLong):
        await run(["1.\n```\nset trips to 0\n```\n2.\n```\nset trips to trips + 1\n```\n3.\n```\nsay trips\n```"], max_lines=2)


async def test_two_single_line_blocks_are_fine():
    text = "```\nset trips to 0\n```\nthen\n```\nsay trips\n```"
    assert await run([text], max_lines=2) == text


def test_count_code_lines():
    assert count_code_lines("```python\na\n\nb\n```") == 2
    assert count_code_lines("```say hi```") == 1


async def test_numbered_inline_code_command_list_is_rejected_in_lesson():
    reply = (
        "رتب الأوامر دي:\n"
        "1. `go to scrap pile`\n"
        "2. `pick up materials`\n"
        "3. `go to hub`\n"
        "4. `drop all`\n"
    )
    out = []

    async def emit(t):
        out.append(t)

    f = CodeBlockFilter(emit, max_lines=2)
    await f.feed(reply)
    with pytest.raises(CodeTooLong):
        await f.close()
