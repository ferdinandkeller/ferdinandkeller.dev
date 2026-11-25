---
title: "The simplest hash one can think of"
description: "Bootstrapping a compiler from raw binary needs string comparisons. Here is the simplest FNV-style hash that does the job, and how to pick its prime."
pubDate: 2026-04-23
tags: ["assembly", "hashing", "fnv"]
mediumUrl: "https://ferdinandkeller.medium.com/the-simplest-hash-one-can-think-of-56e0c6e6f382"
cover: "./cover.jpg"
coverAlt: "Antique technologue, like what we are writing ;)"
coverCaption: "Photo by [PJ Gal-Szabo](https://unsplash.com/@pjgalszabo?utm_source=medium&utm_medium=referral) on [Unsplash](https://unsplash.com?utm_source=medium&utm_medium=referral)"
---

## The WHY

I’ve been preparing a series of articles on how to **bootstrap a C compiler from scratch** (no guaranteed timeline though).

And lo and behold, I mean **ABSOLUTE SCRATCH !** No bootstrapping from Python or Rust or C, no copying existing code, no nothing. We will even choose an ISA (Instruction Set Architecture, basically ARM vs X86 vs RISCV), **and write a custom VM** (how cool is that?). Our first program will have to be written in raw binary instructions (not even assembly) literally entered bit-by-bit !

The underlying objective is that you could recreate a proper C language from absolute scratch and no documentation, even if you suddenly found yourself alone on a remote island with no internet or books whatsoever. You might have bigger problems by then, but not knowing how to bootstrap C won’t be one of them. *(nb: Animes fans can choose the isekai route instead if that makes them more comfortable.)*

You could later on mirror that knowledge and create your own languages, or port existing ones to whatever platform you cherish — like a Minecraft computer.

**Through my journey, I discovered something important: I took string comparisons for granted.** They are ubiquitous, especially when creating assemblers or tokenizers, but a real fucking pain in the ass to write using raw binary instructions (or even in assembly for that matter).

## The WHAT

**So what might be the solution ? Hashes of course !**

The principle of a hash is trivial — take some input data, mix everything deterministically, and get a fixed-sized number out. Comparing two strings only requires ingesting both of them individually, computing their hash, and then comparing their respective digest.

Easy right ? Of course there is always the chance that a collision happens, so we have to design our hash function carefully to avoid that.

**The problem is the hash function complexity.**

Like I said, the goal is to keep it simple. [Cryptographic hash functions are better](https://simple.wikipedia.org/wiki/Cryptographic_hash_function), but I don’t want to write SHA-3 in binary. [The spec is just too big](https://csrc.nist.gov/pubs/fips/202/final). Funny to write in C, not so much raw.

## The HOW

### First Principles

Here is the most basic hash function one could think of:

```text
hash := SEED
for char in string:
    hash := hash XOR char
    hash := hash MUL PRIME
return hash
```

1.  you start with a seed value
2.  you xor your data chunk by chunk (here byte by byte)
3.  and to make sure “ab” and “ba” don’t get the same hash, you shift it after each operation

The XOR and MUL operations could be reversed if desired.

Note that we don’t shift by any old number, we want a number that has the longest cycle possible (necessary if we just provide a string of null for example, else we would loop back and then two strings have the same hash), and that is mathematically provably obtainable for p = 3 or 5 mod 8. You can check the math on the wikipedia page if interested, I don’t want to lose everyone going into what [Rings](https://en.wikipedia.org/wiki/Ring_\(mathematics\)) and [Multiplicative Order](https://en.wikipedia.org/wiki/Multiplicative_order) are.

We also make a few empirical design choices that tend to improve the distribution:

1.  we want to reduce the likelihood of structured bit patterns to mix things better, so we make sure to multiply using a prime
2.  for the same reason we want the low bits to be a roughly 50/50 distribution of “0” and “1” bits (here we accept 4 or 5 bits set to “1” in b), improving mixing at the same time
3.  we don’t want it to be *too* small, else we won’t take full advantage of the space available with strings that are too shorts and don’t have enough rounds, so we pick a single high bit (2²⁴ here)
4.  but we don’t want it too close to just a high power of two, else we would just shift things left, ending up discarding the beginning of the string, so we keep a single small bit (2⁸ here) to guarantee it won’t happen

The consequence of the rules above leave us to define p as roughly p = 2²⁴+2⁸+b. This makes sure a high bit is set, a low bit is set, that b is interesting enough, and that p is prime. You can tweak it if desired.

Note that you could theoretically use a completely random distribution, and then find the closest prime, and it would theoretically mix things up better, but in practice not that much, and [you would have troubles justifying to others using your algorithm why you chose that number specifically](https://en.wikipedia.org/wiki/Nothing-up-my-sleeve_number). 2²⁴ and 2⁸ are much easier to justify, and sufficient in practice.

The offset on the other hand can be almost whatever, as long as it’s random enough (roughly 50/50 bits distribution). An obvious example why it can't be zero : if your string is a sequence of null chars, then you xor by zero (doing nothing) and you multiply your prime by zero (doing nothing), so no matter the length of your string, the hash ends up being zeoro. Not desirable.

### Nothing-Up-My-Sleeve

Let’s derive the exact values ourself. We are going to use python, as it’s easier to read and run, but this could 100% be written using very basic assembly or even binary instructions.

```python
# we are looking for a 32 bits hash function
mod = 2**32
p = 2**24 + 2**8
p_ = p

while True:
    # approximate square root of p
    # by getting highest non-zero bit of p
    # and then halfing it
    # add one to guarantee we don't undershoot
    # not necessary, just to make things run faster
    k = 1 << (p.bit_length() // 2 + 1)
    # basic trial division
    is_prime = True
    for i in range(2, k + 1):
        if p % i == 0:
            is_prime = False
            break
    b = p - p_
    # the conditions for validity are :
    # 1. p is prime
    # 2. p mod 8 is either 3 or 5
    # 3. b has 4 or 5 bits set
    if is_prime and p % 8 in (3, 5) and b.bit_count() in (4, 5):
        print(f"p: {p:032b}, {p}")
        print(f"b: {b:032b}, {b}")
        break
    p += 1
```

The code produces the following output

```text
p: 00000001000000000000000100011011, 16777499
b: 00000000000000000000000000011011, 27
```

So our prime is p = 16777499.

We can then derive an arbitrary offset using the following code

```python
def hash_string(s: str) -> int:
    h = 0 # temporarily set seed to zero
    for c in s:
        # first xor then multiply
        h ^= ord(c)
        h *= p
        h %= mod
    return h

seed = hash_string("ferdinand keller is awesome")
print(seed)
print(f"s: {seed:032b}")
```

```text
4133342523
s: 11110110010111011100110100111011
```

giving us seed = 4133342523.

## Conclusion

We now have a very simple hash function we can use everywhere by simply starting with our seed and multiplying with our prime.

```python
def hash_string(s: str) -> int:
    h = 4133342523
    for c in s:
        h ^= ord(c)
        h *= 16777499
        h %= mod
    return h
```

What we just discovered from first principles is very close to the [FNV Hash Function](https://en.wikipedia.org/wiki/Fowler%E2%80%93Noll%E2%80%93Vo_hash_function), though they do a few things differently, notably:

-   they compute the seed using another algorithm almost identical but where XOR and MUL are done in the opposite order
-   the arbitrary string they hash for the seed is different
-   they have an additional constraint on the prime, derived from empirical test on real-world data, where p mod 2⁴⁰-2²⁴-1 > 2²⁴+2⁸+2⁷
-   the seed is called the offset
-   the exact parameters have been stress-tested on datasets to prove they are optimal or close to optimal (making FNV-1a better than my custom one)
-   2²⁴ and 2⁸ are properly justified and not just kind of hand given like I just did

The actual FNV-1a spec suggests using the prime p=16777619 and the seed s=2166136261 instead. Interesting to note that [the spec](http://www.isthe.com/chongo/tech/comp/fnv/#:~:text==%205%2C%20both-,16777499,-and%2016777619%20could) does recognize our prime (16777499) as equivalently good, or even better in some cases !

**And done !** Now we have cheap and easy *(approximate)* string comparison !
