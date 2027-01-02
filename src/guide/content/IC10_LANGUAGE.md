# IC10: Complete Specification of the Stationeers In-Game Language

This document describes IC10 as a target platform for writing programs and developing a higher-level language compiler. It covers the execution model, syntax, registers, jumps, stack, subroutines, devices, numeric behavior, and the complete set of 154 documented instructions, including the deprecated `label`.

The document is based on the source code of the `ic10`, `IcX`, `exact-ic10-math`, `assets`, `monaco-lang-ic10`, and `vscode-ic10` repositories, sample programs, and the Stationeers Community Wiki. The main sections describe game behavior. Confirmed differences in the current local emulator are collected in Section 16; these are important to consider when testing a compiler.

## Contents

1. [Quick Start](#1-quick-start)
2. [Machine Model and Limits](#2-machine-model-and-limits)
3. [Source Code Syntax](#3-source-code-syntax)
4. [Values, Registers, and Addressing](#4-values-registers-and-addressing)
5. [Execution Model](#5-execution-model)
6. [Jumps and Branches](#6-jumps-and-branches)
7. [Stack](#7-stack)
8. [Functions and Calling Convention](#8-functions-and-calling-convention)
9. [Devices, Networks, and I/O](#9-devices-networks-and-io)
10. [Numeric Semantics](#10-numeric-semantics)
11. [Complete Instruction Reference](#11-complete-instruction-reference)
12. [Advanced Examples](#12-advanced-examples)
13. [Recommendations for a Higher-Level Language](#13-recommendations-for-a-higher-level-language)
14. [Common Mistakes](#14-common-mistakes)
15. [Property and Constant Reference](#15-property-and-constant-reference)
16. [Local Emulator Differences](#16-local-emulator-differences)
17. [Sources](#17-sources)

---

## 1. Quick Start

IC10 is a compact assembly language with MIPS-like `opcode destination operands` notation. One physical line contains one instruction, label, or comment. Calculations operate on numbers in registers; devices are read and modified through named logic properties.

Example: a thermostat with hysteresis. The sensor is connected to `d0`, and the heater to `d1`.

```ic10
alias Sensor d0
alias Heater d1
define TURN_ON_BELOW 293.15
define TURN_OFF_ABOVE 295.15

main:
yield
bdns Sensor safe_off
l r0 Sensor Temperature
blt r0 TURN_ON_BELOW turn_on
bgt r0 TURN_OFF_ABOVE turn_off
j main

turn_on:
s Heater On 1
j main

turn_off:
s Heater On 0
j main

safe_off:
s Heater On 0
j main
```

Here:

- `293.15 K = 20 °C`, `295.15 K = 23 °C`; the game's `Temperature` property is expressed in kelvins.
- `l r0 Sensor Temperature` reads the temperature into `r0`.
- `blt` and `bgt` conditionally branch to a label.
- Between the thresholds, the heater retains its state: this is hysteresis, which prevents frequent switching.
- `yield` ends program execution for the current game tick.
- `bdns Sensor safe_off` handles the absence of a device on port `d0`.

---

## 2. Machine Model and Limits

### 2.1. Resources

| Resource                  |                    Value | Implication for a program or compiler                                |
| ------------------------- | -----------------------: | -------------------------------------------------------------------- |
| General-purpose registers |                 `r0–r15` | 16 numeric cells                                                     |
| Stack pointer             |               `sp = r16` | Contains the index of the next free stack cell                       |
| Return address            |               `ra = r17` | Written by `jal` and `*al` instructions                              |
| Chip stack                |              512 numbers | Shared by data, local variables, and return addresses                |
| Device connections        |          Usually `d0–d5` | Assigned with a screwdriver on the chip housing                      |
| Housing device            |                     `db` | The chip housing or the device into whose slot the chip is installed |
| Program lines             |                Up to 128 | Instructions, labels, comments, and blank lines all count            |
| Line length               |      Up to 90 characters | The limit is checked after final code generation                     |
| Program size              |         Up to 4096 bytes | Line endings also take space; CRLF occupies 2 bytes in the game      |
| Execution budget          | Up to 128 lines per tick | Execution then automatically pauses until the next tick              |
| Game tick                 |              About 0.5 s | 2 ticks per second                                                   |

All size limits apply simultaneously. A program of short lines is still limited to 128 lines, while a program of long lines may reach the 4096-byte limit first.

### 2.2. Chip state

In the game, registers and the stack persist when power is turned off and when a new program is written to a previously used chip. Execution starts at line 0 when the chip is programmed and installed, but previous numeric values may remain. Therefore, a working program explicitly initializes every register it uses and the required `sp` state.

Reaching the end of the source stops execution on the last line; there is no automatic return to line 0. A typical automation program contains a main loop.

### 2.3. No event model

IC10 uses cyclic polling. A device property change does not itself invoke chip code. The program periodically reads properties through `l`, `ls`, `lb`, and related instructions, then changes state or outputs.

Two common organizational approaches are:

- **main loop** — handles all tasks sequentially each tick;
- **finite-state machine** — each section of the loop represents a state and remains there until a transition condition is met.

---

## 3. Source Code Syntax

### 3.1. Lines

Portable form:

```text
program       = { source-line }
source-line   = instruction [comment]
              | label [comment]
              | comment
              | empty-line
instruction   = opcode { whitespace argument }
label         = identifier ":"
comment       = "#" { character-until-newline }
```

Example:

```ic10
# Read the sensor and mirror its value to the housing display.
alias Sensor d0
alias Value r0

main:
yield
l Value Sensor Pressure  # Pressure is measured in kPa.
s db Setting Value
j main
```

Notation rules:

- arguments are separated by whitespace; commas are not used between them;
- `#` starts a comment that continues to the end of the line;
- a label is written as `name:`; placing a label on its own line is the most portable form;
- instruction mnemonics are conventionally lowercase: `add`, `beqz`, `lb`;
- label, alias, and define names are case-sensitive;
- `[A-Za-z_][A-Za-z0-9_]*` is recommended for custom identifiers;
- arithmetic expressions are not available in arguments: calculating `x + 1` requires a separate `add` instruction.

**Physical line numbering in the game and VS Code.** In-game IC10 editor line numbers and runtime errors reported as `at line N` use 0-based physical line indices. Blank lines, comment lines, `alias` lines, and label lines all count as physical lines, and `TrimEnd()` trailing-whitespace trimming plus the game editor limits apply (at most 128 lines, 4096 characters total, and 90 characters per line). VS Code gutter line numbers and breakpoints are always 1-based (DAP), even though LSP ranges are 0-based internally. To convert a game line reference to VS Code, use **VS Code line = game line N + 1** (game line 34 is VS Code line 35). Extension error messages show both locations, for example `main.ic10:35:1 (IC10 line 34) ...`, and LSP diagnostics underline the matching VS Code line while appending an `[IC10 line N]` suffix.

### 3.2. `alias`

```text
alias name r?
alias name d?
```

`alias` gives a register or device a readable name:

```ic10
alias Sensor d0
alias Heater d1
alias Temperature r0
alias ShouldHeat r1

l Temperature Sensor Temperature
slt ShouldHeat Temperature 293.15
s Heater On ShouldHeat
```

A device alias is also displayed next to the corresponding housing screw. It describes the expected connection, while the physical port assignment is performed with a screwdriver.

An `alias` executed again can reassign a name to another register or port. This technique is used in device-selection tables, but complicates static analysis: a compiler should either restrict such reassignments or account for them in control-flow analysis.

### 3.3. `define`

```text
define name value
```

`define` introduces a named number:

```ic10
define KELVIN_OFFSET 273.15
define TARGET_PRESSURE 101.325
define BATTERY HASH("StructureBattery")
define READY_TEXT STR("READY")
```

The name is used in a numeric argument position:

```ic10
sub r0 r0 KELVIN_OFFSET
lb r1 BATTERY Charge Sum
```

For simple and predictable symbol resolution, place the definition before its first use. The value is fixed; mutable data is stored in registers or on the stack.

### 3.4. Labels

A label receives a numeric value: the zero-based index of its physical line:

```ic10
move r0 0       # line 0
j done          # line 1
move r0 99      # line 2
done:           # line 3; done = 3
add r0 r0 1     # line 4
```

Labels are resolved before jumps execute, so forward references are allowed. A label value can be placed in a register (`move r0 done`) and used for an indirect jump or return.

Because comments and blank lines occupy addresses, numeric absolute targets and relative offsets are calculated after final source layout. Handwritten code should preferably use labels.

### 3.5. Numeric literals

| Form              | Example                             |                   Value |
| ----------------- | ----------------------------------- | ----------------------: |
| Decimal integer   | `42`, `-17`                         |                 42, −17 |
| Decimal fraction  | `273.15`, `-0.5`                    |   Floating-point number |
| Hexadecimal       | `$FF`, `$DEADBEEF`                  |         255, 3735928559 |
| Binary            | `%1010`, `%1111`                    |                  10, 15 |
| String hash       | `HASH("StructureBattery")`          |           Signed CRC-32 |
| Packed ASCII      | `STR("READY")`                      | Number for text display |
| Built-in constant | `pi`, `Color.Red`, `GasType.Oxygen` |   Number from game data |

In game notation, `_` can serve as a visual digit separator in binary and hexadecimal literals. Generated code is more reliable without separators.

### 3.6. `HASH()` and `STR()`

`HASH("text")` calculates the game's CRC-32 of a string and returns a signed 32-bit number. It is used for:

- a prefab type: `HASH("StructureGasSensor")`;
- a custom device name: `HASH("Hangar Sensor")`;
- item and reagent hashes where the corresponding value is expected.

The string must exactly match the name, including case and spaces:

```ic10
define SENSOR_TYPE HASH("StructureGasSensor")
define SENSOR_NAME HASH("Hangar Sensor")
lbn r0 SENSOR_TYPE SENSOR_NAME Temperature Average
```

`STR("text")` packs 1 to 6 ASCII characters, 8 bits per character, into a number. The order corresponds to repeatedly shifting left and adding the next byte: `STR("abc") = 6382179`. This is a numeric format for displays, not a runtime string type.

```ic10
alias Display d0
s Display Mode DisplayMode.String
s Display Setting STR("READY")
```

---

## 4. Values, Registers, and Addressing

### 4.1. Unified numeric representation

The common register data type is an IEEE-754 double-precision number (`double`). Boolean values are represented by numbers:

- a false comparison result is `0`;
- a true comparison result is `1`;
- in `select` and conditions such as `bnez`, any nonzero value is considered true;
- `NaN` is a nonzero value for `select`.

Integers within 53 bits of precision are represented exactly. Bitwise operations temporarily interpret a number as an integer, but the result is again stored as a `double`; this matters for large 64-bit values.

### 4.2. Registers

| Register    | Role                                                              |
| ----------- | ----------------------------------------------------------------- |
| `r0–r15`    | Arguments, results, temporaries, and persistent program variables |
| `r16`, `sp` | Pointer to the next free stack cell                               |
| `r17`, `ra` | Subroutine return address                                         |

`sp` and `ra` are accessible to ordinary instructions:

```ic10
move sp 0
add ra ra 1
```

This freedom makes custom ABIs and nontrivial jumps possible, but accidentally writing to these registers breaks the stack or function return.

### 4.3. Indirect register addressing

An additional `r` turns a register into a pointer to another register number:

```ic10
move r0 5
move rr0 42     # r5 = 42
move r1 rr0     # r1 = 42
```

A chain can contain multiple levels:

```ic10
move r1 2
move r2 3
move rrr1 7     # r3 = 7: r1 -> r2 -> r3
```

General rule:

- `rN` — register `N` itself;
- `rrN` — the register whose number is stored in `rN`;
- `rrrN` — one more level of dereferencing.

Indirect addressing is allowed in both destination and source positions. The chain values must ultimately produce a valid register number.

### 4.4. Device addressing

| Form                      | Meaning                                                   |
| ------------------------- | --------------------------------------------------------- |
| `d0–d5`                   | Housing port with the corresponding number                |
| `db`                      | The housing itself or the device containing the chip slot |
| `dr0`                     | The port whose number is stored in `r0`                   |
| `drr0`                    | Multilevel indirect addressing of a port number           |
| `r5` in a device position | Device with the `ReferenceId` stored in `r5`              |
| `d0:0`                    | Connection port 0 of the device on `d0`                   |
| `dr0:1`                   | Port 1 of an indirectly addressed device                  |

Example of the difference between `dr0` and `r0`:

```ic10
move r0 2
s dr0 On 1          # Writes d2.On.

l r0 d0 ReferenceId
l r1 r0 Temperature # r0 contains a device ReferenceId.
```

Indirect ports are convenient for loops:

```ic10
move r0 0
loop:
s dr0 On 0
add r0 r0 1
blt r0 6 loop
```

---

## 5. Execution Model

### 5.1. Program counter

`PC` contains the index of the current physical line. Numbering starts at 0.

An ordinary instruction finishes by advancing to `PC + 1`. Labels, blank lines, and comments also occupy positions and count toward the execution budget.

For a taken absolute jump:

```text
PC := target
```

For a taken relative jump:

```text
PC := PC + signed_offset
```

There is no additional increment after a jump has been taken. If a branch condition is false, execution advances normally to `PC + 1`.

### 5.2. Ticks and `yield`

A program executes until one of the following events:

- `yield` is encountered — pause until the next game tick;
- `sleep seconds` is encountered — pause for the specified time;
- the budget of 128 executed lines is exhausted — automatic pause until the next tick;
- the end of the program is reached or an error occurs.

After `yield` or budget exhaustion, execution resumes from the next saved position. Registers and the stack are preserved.

Typical main loop:

```ic10
main:
yield
l r0 d0 Pressure
s db Setting r0
j main
```

Without `yield`, a short loop can run several times in one tick, repeatedly reading values the game has not yet updated. An automatic pause can also occur at an arbitrary point in the algorithm. An explicit `yield` makes iteration boundaries predictable.

### 5.3. Argument order

Most computational instructions use this order:

```text
opcode destination operand_a [operand_b] [operand_c]
```

For example:

```ic10
add r0 r1 r2    # r0 = r1 + r2
sub r3 r0 1     # r3 = r0 - 1
mul r0 r0 2     # r0 = r0 * 2
```

Device-read instructions place the result in the first argument, while device-write instructions begin with the device:

```ic10
l r0 d0 Temperature
s d1 On r0
```

---

## 6. Jumps and Branches

### 6.1. Unconditional jumps

| Instruction | Syntax       | Action                                                   |
| ----------- | ------------ | -------------------------------------------------------- |
| `j`         | `j target`   | Absolute jump to a label, line number, or register value |
| `jal`       | `jal target` | Saves `PC + 1` in `ra`, then performs an absolute jump   |
| `jr`        | `jr offset`  | Relative jump `PC := PC + offset`                        |

Examples of `jr` for an instruction located on line 10:

| Argument |                                New `PC` |
| -------: | --------------------------------------: |
|  `jr -2` |                                       8 |
|   `jr 0` |             10, repeating the same line |
|   `jr 1` | 11, normally advancing to the next line |
|   `jr 3` |                                      13 |

The target of `j` and `jal` can be a register. This is used for `j ra` returns and computed jumps.

A numeric literal target such as `j 18` is a 0-based physical line index in both the game and the emulator, just like label addresses. `j 18` therefore jumps to game line index 18, which is line 19 in the VS Code gutter (and to the generated instruction at that index in IcX output). A numeric jump `j <N>` to a line index past the end of the program halts execution at program end rather than wrapping or looping.

### 6.2. Condition naming system

A name is composed of a prefix, condition, and suffixes:

- `b` — absolute branch;
- `br` — relative branch;
- `s` — write `1` or `0` to a register;
- `eq`, `ne`, `gt`, `ge`, `lt`, `le` — equal, not equal, greater than, greater than or equal, less than, less than or equal;
- `z` — comparison with zero;
- `ap`, `na` — approximately equal or not equal;
- `nan` — `NaN` check;
- `dse`, `dns` — device assigned or not assigned;
- `al` — when an absolute branch is taken, additionally write `PC + 1` to `ra`.

Examples:

```ic10
beq r0 r1 equal       # if r0 == r1
bnez r0 nonzero       # if r0 != 0
bgtzal r0 positive    # if r0 > 0, call positive
breq r0 r1 -3         # relative branch if r0 == r1
sgt r2 r0 r1          # r2 = r0 > r1 ? 1 : 0
seqz r0 r0            # logical NOT for a 0/1 flag
```

The `al` suffix applies to absolute branches. Relative `br*` forms do not have `*al` variants.

### 6.3. Basic argument forms

Notation: `line` is an absolute target, `off` is a relative offset, and `a`, `b`, `c` are numbers or register values.

| Family                           | Form             |
| -------------------------------- | ---------------- |
| Binary absolute                  | `bXX a b line`   |
| Binary absolute with return link | `bXXal a b line` |
| Absolute comparison with zero    | `bXXz a line`    |
| Same, writing `ra`               | `bXXzal a line`  |
| Binary relative                  | `brXX a b off`   |
| Relative comparison with zero    | `brXXz a off`    |
| Set binary comparison            | `sXX result a b` |
| Set comparison with zero         | `sXXz result a`  |

Here `XX` is one of `eq`, `ne`, `gt`, `ge`, `lt`, `le`.

### 6.4. Approximate comparisons

For floating-point values, exact equality is often too strict. The basic form is:

```text
approximately_equal(a, b, c) :=
    abs(a - b) <= max(c * max(abs(a), abs(b)), float_epsilon * 8)
```

`c` is the relative tolerance. For example, `0.01` corresponds to a scalable bound of approximately 1%.

```ic10
sap r0 r1 r2 0.01       # r0 = approximately_equal(r1, r2, 0.01)
sna r0 r1 r2 0.01       # Inverse result.
bap r0 100 0.02 close   # Branch if close to 100.
```

Comparison-with-zero forms retain the tolerance argument `b`:

```text
sapz  result a b
snaz  result a b
bapz  a b line
bnaz  a b line
brapz a b off
brnaz a b off
```

Their conditions correspond to `sap(a, 0, b)` and `sna(a, 0, b)`. Use `seqz` and `snez` for an ordinary strict zero check.

### 6.5. Checking `NaN`

| Instruction   | Result or condition                               |
| ------------- | ------------------------------------------------- |
| `snan r? a`   | `r? = 1` if `a` is `NaN`                          |
| `snanz r? a`  | `r? = 1` if `a` is a number, including infinities |
| `bnan a line` | Absolute branch on `NaN`                          |
| `brnan a off` | Relative branch on `NaN`                          |

To branch on a valid number, obtain a flag with `snanz` and apply `bnez`.

### 6.6. Device-state branches

| Instruction            | Condition and form                                        |
| ---------------------- | --------------------------------------------------------- |
| `bdse dev line`        | Device is assigned                                        |
| `bdns dev line`        | Device is not assigned                                    |
| `bdseal dev line`      | `bdse` plus return-address write                          |
| `bdnsal dev line`      | `bdns` plus return-address write                          |
| `brdse dev off`        | Relative `bdse`                                           |
| `brdns dev off`        | Relative `bdns`                                           |
| `sdse result dev`      | Write 1/0 according to the `bdse` condition               |
| `sdns result dev`      | Write 1/0 according to the `bdns` condition               |
| `bdnvl dev logic line` | Device does not support reading the specified `LogicType` |
| `bdnvs dev logic line` | Device does not support writing the specified `LogicType` |

Example of guarding an optional display:

```ic10
alias Display d2
bdns Display no_display
s Display Setting r0
no_display:
```

### 6.7. Computed jump and selection table

`jr` makes a compact alternative-selection table possible. Each option below occupies two lines: an assignment and a jump to the common ending.

```ic10
# r0 = index in [0, 2]
mul r1 r0 2
add r1 r1 1
jr r1
move r2 100
j selected
move r2 200
j selected
move r2 300
j selected
selected:
s db Setting r2
```

When `r0 = 0`, the offset is 1 and the first `move` is selected; when `r0 = 1`, the offset is 3; when `r0 = 2`, it is 5. Before the table, the compiler must ensure that the index is within the valid range.

---

## 7. Stack

### 7.1. Model

The chip stack is addressable memory containing 512 numbers with indices `0–511`. It grows toward higher addresses. `sp` points to the next free cell, not the last written element.

For a known initial state:

```ic10
move sp 0
```

Basic operations:

```text
push a:      stack[sp] = a;  sp = sp + 1
pop result:  sp = sp - 1;    result = stack[sp]
peek result: result = stack[sp - 1]; sp unchanged
poke i a:    stack[i] = a;   sp unchanged
```

Valid pointer positions in the game:

- for `push`: `sp` from 0 to 511;
- for `pop` and `peek`: `sp` from 1 to 512.

Going beyond these bounds causes a stack overflow or underflow error.

### 7.2. LIFO example

```ic10
move sp 0
push 10          # stack[0] = 10, sp = 1
push 20          # stack[1] = 20, sp = 2
peek r0          # r0 = 20, sp = 2
pop r1           # r1 = 20, sp = 1
pop r2           # r2 = 10, sp = 0
```

`peek` reads the top again and is especially convenient for accessing data in the current frame without destroying it.

### 7.3. Random access

`poke` writes any valid address without changing `sp`:

```ic10
move sp 8
move r0 123
poke 3 r0         # stack[3] = 123, sp remains 8
```

On an IC Housing, its own stack is accessible through `db`:

```ic10
get r1 db 3       # r1 = stack[3]
put db 4 r1       # stack[4] = r1
```

A portable workaround for reading an arbitrary cell on devices where `get db` is unavailable:

```ic10
move r2 sp        # Save the real stack pointer.
move sp 4         # Index 3 + 1.
peek r0           # Read stack[3].
move sp r2        # Restore the stack pointer.
```

Use `clr db` and `clr device` to clear memory. Before using the stack as LIFO again, separately set the required `sp`.

### 7.4. Traversing as an array

Nondestructive traversal of cells `[0, 5)`:

```ic10
move sp 0
traverse:
add sp sp 1
peek r0           # Current array element.
# Use r0 here.
blt sp 5 traverse
```

Reverse destructive traversal of five elements:

```ic10
move sp 5
reverse:
pop r0
# Use r0 here.
bgtz sp reverse
```

### 7.5. Other devices' memory

| Instruction              | Purpose                                            |
| ------------------------ | -------------------------------------------------- |
| `get result dev address` | Read a device's stack through a port or reference  |
| `put dev address value`  | Write a device's stack through a port or reference |
| `getd result id address` | Read by `ReferenceId`                              |
| `putd id address value`  | Write by `ReferenceId`                             |
| `clr dev`                | Clear device memory                                |
| `clrd id`                | Clear device memory by `ReferenceId`               |

These operations allow chips to communicate. The program itself defines the value layout protocol, readiness indicator, and data-length coordination.

### 7.6. State persistence

The game stack persists across power loss and code changes on the same chip. It can be used for persistent tables, but a new program must explicitly initialize the data structure if it relies on specific contents.

---

## 8. Functions and Calling Convention

### 8.1. Subroutines

A function in IC10 is a label invoked through `jal` or a conditional `*al` instruction, with a return through `j ra`.

```ic10
main:
move r0 12
move r1 18
jal average
s db Setting r0
yield
j main

average:
add r0 r0 r1
div r0 r0 2
j ra
```

At the moment of the call:

```text
ra = index_of_jal + 1
PC = target
```

Returning with `j ra` resumes execution at the instruction following `jal`.

A conditional call writes `ra` only when the condition is met:

```ic10
beqzal r0 handle_zero
bgtzal r0 handle_positive
```

A return can also be conditional because `ra` is a numeric target:

```ic10
beqz r0 ra
```

### 8.2. Nested calls

There is only one `ra` per chip. Before calling another subroutine, a non-leaf function saves it on the stack:

```ic10
outer:
push ra
# Prepare arguments.
jal inner
# Use the result.
pop ra
j ra

inner:
add r0 r0 1
j ra
```

Every return path must restore `sp` and `ra`. An early exit before restoring the frame corrupts the call chain.

### 8.3. Recursion

Recursion uses the same mechanism: each call saves at least the return address and required local values. Maximum depth is limited by the 512 stack cells, the register ABI, and the execution budget.

See Section 12.1 for a complete factorial example.

### 8.4. Proposed compiler ABI

The language does not prescribe register allocation. A future compiler could adopt the following convention:

| Element                                | Proposed rule                                                          |
| -------------------------------------- | ---------------------------------------------------------------------- |
| Arguments 1–4                          | `r0–r3`                                                                |
| Results                                | `r0–r1`                                                                |
| Temporaries and caller-saved registers | `r0–r11`                                                               |
| Callee-saved registers                 | `r12–r15`                                                              |
| Return address                         | `ra`; a non-leaf function saves it with `push ra`                      |
| Stack pointer                          | `sp`; equals its entry value on exit, less any agreed argument cleanup |
| Local variables                        | A stack frame or spilled registers                                     |
| Additional arguments                   | The stack or a pointer to a prebuilt numeric record                    |

Example of saving a callee-saved register:

```ic10
function:
push ra
push r12
# Function body may use r12.
pop r12
pop ra
j ra
```

This ABI is a design rule for a code generator. Community examples may use different conventions.

### 8.5. Stack frame

A simple non-leaf function frame:

```text
higher addresses
+----------------------+
| locals / spilled    |
+----------------------+
| saved r12–r15       |
+----------------------+
| saved ra            | <- entry sp after push ra
+----------------------+
| caller data         |
lower addresses
```

Frame design must account for how arbitrary cells are read: `get db address` is available on an IC Housing; the universal approach of temporarily changing `sp` requires additional instructions and pointer preservation. This significantly affects the cost of local variables and register spills.

### 8.6. Implemented IcX functions and ABI

The `IcX` repository implements user functions with numeric arguments and results. Both block forms are accepted:

```icx
func add(a, b) {
  return a + b
}

func twice(value) begin
  return add(value, value)
end

var result = twice(2)
twice(3) # A call may also be used as a statement.
```

Declaration parameters may be separated by commas or whitespace (`func add(a b)`); call arguments are comma-separated expressions. Arguments are evaluated once from left to right. `return expression` produces a result, while a bare `return` and reaching the end of a function both produce `0`.

Functions are declared at the top level of a housing and are visible throughout it, including before their declaration. Each housing has an independent function namespace. Nested declarations and cross-housing calls are rejected. Functions can access outer housing variables, devices, constants, built-in functions, and other user functions. Direct and mutual recursion is diagnosed because the current ABI uses static parameter and local-variable cells rather than recursive frames.

The implemented calling convention is:

| Element                  | IcX rule                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------- |
| Parameters               | Evaluated left to right and stored in static memory cells in the owning housing    |
| Ordinary local variables | Static memory in the owning housing                                                |
| Result                   | `r14`; initialized to `0` on entry                                                 |
| Explicitly pinned locals | `var name in r0` through `r13`; saved in the prologue and restored in the epilogue |
| Return address           | `ra`; every function saves it with `push ra` and restores it before `j ra`         |
| Dynamic stack area       | Starts after the static local and remote-memory cells allocated by the compiler    |
| Main-section layout      | A jump skips the generated function bodies, so they execute only when called       |

For `var result = add(2, 3)` with parameters in cells `0` and `1`, the generated code has this shape:

```ic10
move sp 2
move r14 2
poke 0 r14
move r14 3
poke 1 r14
move ra __icx_call_return
j __icx_func_add
__icx_call_return:
move r0 r14
j __icx_program_end

__icx_func_add:
push ra
move r14 0
get r14 db 0
get r15 db 1
add r14 r14 r15
j __icx_return_add
__icx_return_add:
pop ra
j ra

__icx_program_end:
```

The caller writes an explicit return label into `ra` instead of relying on `jal`. This is equivalent to the documented `PC + 1` calling convention and also works with the current local emulator difference described in Section 16. A common epilogue restores pinned registers in reverse order, then restores `ra`, so early and nested returns keep the stack balanced.

---

## 9. Devices, Networks, and I/O

### 9.1. Logic properties

A device exposes a set of `LogicType` values, such as `On`, `Setting`, `Pressure`, `Temperature`, and `PrefabHash`. The set and access permissions depend on the specific prefab. The current list is available in Stationpedia and in `ic10/src/Defines/devices.ts`.

Reading and writing:

```ic10
l r0 d0 Temperature # Read a LogicType.
s d1 On 1           # Write a LogicType.
s d1 Setting r0
```

A property may be read-only or write-only. Use `bdnvl` and `bdnvs` to check before a questionable operation, or use device data to check in advance in the compiler.

A property position accepts either a short name (`Temperature`) or a full numeric constant (`LogicType.Temperature`). The numeric value can be placed in a register to select a property dynamically:

```ic10
move r1 LogicType.Pressure
l r0 d0 r1
```

### 9.2. Access by `ReferenceId`

`ReferenceId` is a unique numeric identifier for a device instance. It can be read and saved:

```ic10
l r5 d0 ReferenceId
ld r0 r5 Temperature
sd r5 On 1
```

Operation correspondence:

| Through a port or universal reference | By `ReferenceId` only | Action           |
| ------------------------------------- | --------------------- | ---------------- |
| `l result dev logic`                  | `ld result id logic`  | Read a property  |
| `s dev logic value`                   | `sd id logic value`   | Write a property |
| `get result dev addr`                 | `getd result id addr` | Read memory      |
| `put dev addr value`                  | `putd id addr value`  | Write memory     |
| `clr dev`                             | `clrd id`             | Clear memory     |

`l` and `s` also accept a register containing a `ReferenceId`; `ld` and `sd` make the intent explicit.

In the VS Code extension's emulator environments (`.ic.json`), a device exposes `ReferenceId` equal to its numeric device `id` by default, which matches ID-based device addressing. This default value is not written into the saved `.ic.json` `props` array; only an explicitly configured property is stored there, and an explicit `props` entry overrides the default.

### 9.3. Slots

A slot contains an item or nested device and has its own set of `LogicSlotType` values:

```ic10
ls r0 d0 0 Occupied
ls r1 d0 0 OccupantHash
ls r2 d0 0 Quantity
ss d0 0 Lock 1
```

Slots are numbered from 0 in IC10, even if the device user interface displays them starting at 1.

Common slot properties:

| Property                                   | Meaning                               |
| ------------------------------------------ | ------------------------------------- |
| `Occupied`                                 | Whether the slot is occupied          |
| `OccupantHash`, `PrefabHash`               | Hash of the contents                  |
| `Quantity`, `MaxQuantity`                  | Current and maximum quantity          |
| `Class`, `SortingClass`                    | Item class                            |
| `Temperature`, `Pressure`, `Charge`        | State of the contents                 |
| `Growth`, `Mature`, `Health`, `Efficiency` | Plant state                           |
| `On`, `Open`, `Lock`, `Mode`               | Controllable parameters, if supported |
| `ReferenceId`                              | Identifier of the contents            |

### 9.4. Reagents

Machines with reagents support `lr`:

```text
lr result dev reagentMode reagentHash
```

| Mode            | Value | Result                                          |
| --------------- | ----: | ----------------------------------------------- |
| `Contents`      |     0 | Amount of the specified reagent in the device   |
| `Required`      |     1 | Missing amount for the selected recipe          |
| `Recipe`        |     2 | Amount required by the recipe                   |
| `TotalContents` |     3 | Total contents; the specific reagent is ignored |

Example:

```ic10
lr r0 d0 Contents HASH("Iron")
lr r1 d0 Required HASH("Copper")
```

`rmap result dev reagentHash` converts a reagent hash into the hash of the item that the device expects for replenishing it, for example `Iron` into `ItemIronIngot`.

### 9.5. Batch operations by type

Batch instructions operate on all matching devices on the housing's output data network. They address a **prefab type**, not a `d?` port:

```ic10
define BATTERY HASH("StructureBattery")
lb r0 BATTERY Charge Sum
sb HASH("StructureWallLight") On 1
```

Aggregation modes:

| Mode      | Value | Result                     |
| --------- | ----: | -------------------------- |
| `Average` |     0 | Arithmetic mean            |
| `Sum`     |     1 | Sum                        |
| `Minimum` |     2 | Minimum                    |
| `Maximum` |     3 | Maximum                    |
| `Count`   |     4 | Number of matching devices |

Names and numbers are interchangeable: `Sum` and `1` specify the same mode.

For an empty device set, game data and the wiki describe these results:

| Mode      | Empty-read result                                                   |
| --------- | ------------------------------------------------------------------- |
| `Average` | `nan`                                                               |
| `Sum`     | `0`                                                                 |
| `Minimum` | `0` in the tested game version; historical versions returned `pinf` |
| `Maximum` | `ninf`                                                              |
| `Count`   | `0`                                                                 |

Before using an average, it is useful to check the count or `NaN`:

```ic10
define SENSOR HASH("StructureGasSensor")
lb r0 SENSOR PrefabHash Count
beqz r0 no_sensors
lb r1 SENSOR Temperature Average
j sensors_done
no_sensors:
move r1 0
sensors_done:
```

### 9.6. Filtering by name

`lbn` and `sbn` additionally compare `NameHash`:

```ic10
define SENSOR_TYPE HASH("StructureGasSensor")
define SENSOR_NAME HASH("Hangar Sensor")
lbn r0 SENSOR_TYPE SENSOR_NAME Temperature Average
```

The name is assigned with a Labeller. The filter requires both type and name to match.

In the VS Code extension, batch lookups such as `lbn` only find devices connected to the chip's **data network**. The device's `name` field in `.ic.json` is the label hashed by `HASH("Device Name")`, whereas `device.id` is its numeric `ReferenceId`. To make a named lookup succeed, the `name` label in `.ic.json` must hash to the exact `HASH("Device Name")` used in code — in the Visual Editor, rename the device to match the code string including case and spaces. A common pattern is to read `ReferenceId` itself with `lbn` to discover a matching device's numeric ID:

```ic10
lbn r0 HASH("StructureGasSensor") HASH("Hangar Sensor") ReferenceId Maximum
```

### 9.7. Batch slot operations

```text
lbs  result type slot logicSlot batchMode
lbns result type name slot logicSlot batchMode
sbs  type slot logicSlot value
```

Example: total number of items in slot zero of all devices of a given type:

```ic10
define CONTAINER HASH("StructureStorage")
lbs r0 CONTAINER 0 Quantity Sum
```

There is no separate `sbns` instruction in the current set; use `sbn` for writes filtered by type and name, and `sbs` for batch slot writes.

### 9.8. Network ports and channels

The `device:port` syntax selects a physical connection port on a device. A cable network provides eight numeric channels, `Channel0–Channel7`:

```ic10
l r0 d0:0 Channel0
s db:1 Channel3 r0
s dr2:0 Channel7 42
```

For an IC Housing, port 0 is usually data and port 1 is power; consult Stationpedia for the numbering of a specific device. Ports provide access to networks connected to an accessible device.

Channels are intended for communication, and their contents change when network topology changes and the world is unloaded. A channel's initial value is `NaN`, so a communication protocol must include initialization and `snan`/`snanz` checks.

### 9.9. Discovering devices on a network

The modern game supports a special form of `get` with a network reference:

```ic10
get r0 db:0 3
```

Here `db:0` selects the network on housing port 0, and `3` is the device index. The result is the device's `ReferenceId`, or `-1` if no element has that index. Enumeration order is not a stable contract and may change when the network changes.

After obtaining an identifier, you can read properties:

```ic10
get r5 db:0 r6       # r6 = index
l r0 r5 PrefabHash
ld r1 r5 Temperature
```

This mechanism makes it possible to build dynamic device lists on the stack and control instances individually.

### 9.10. Units

| Quantity                                  | Unit or range                              |
| ----------------------------------------- | ------------------------------------------ |
| `Temperature`                             | Kelvins; `°C = K − 273.15`                 |
| `Pressure`                                | kPa; one atmosphere is about `101.325 kPa` |
| `Power`, `PowerActual`, `PowerGeneration` | Watts                                      |
| `Charge`                                  | Joules                                     |
| `Ratio`, `ChargeRatio`, `CompletionRatio` | Usually `0–1`                              |
| `Horizontal`, `Vertical`, `SolarAngle`    | Degrees on devices                         |
| `sin`, `cos`, `tan` arguments             | Radians                                    |
| `Volume`                                  | Liters                                     |
| `TotalMoles`                              | Moles                                      |

---

## 10. Numeric Semantics

### 10.1. IEEE-754 and special values

The constants `nan`, `pinf`, and `ninf` are available. Arithmetic retains standard special cases:

```ic10
div r0 1 0        # pinf
div r1 -1 0       # ninf
div r2 0 0        # nan
sqrt r3 -1        # nan
log r4 0          # ninf
```

Comparisons with `NaN`:

- `seq NaN NaN` returns 0;
- `sne NaN NaN` returns 1;
- ordered comparisons `slt`, `sgt`, `sle`, `sge` with `NaN` return 0;
- `snan` and `bnan` are intended for explicit checks;
- `select` treats `NaN` as a nonzero condition.

### 10.2. Rounding

| Instruction | Rule                                                |
| ----------- | --------------------------------------------------- |
| `floor`     | Toward negative infinity                            |
| `ceil`      | Toward positive infinity                            |
| `trunc`     | Discards the fractional part, toward zero           |
| `round`     | To the nearest integer; ties go to the even integer |

Ties-to-even examples:

```ic10
round r0 2.5      # 2
round r1 3.5      # 4
round r2 -2.5     # -2
trunc r3 -2.9     # -2
floor r4 -2.1     # -3
```

### 10.3. Modulo

`mod` differs from the remainder operator `%`: a negative remainder is corrected by adding the divisor.

Semantics implemented in `exact-ic10-math`:

```text
r = a % b
if r < 0:
    r = r + b
```

Examples:

```ic10
mod r0 22 20      # 2
mod r1 -7 4       # 1
mod r2 -30 360    # 330
```

This formula is especially convenient for normalizing angles and ring buffers. A negative divisor requires a separate differential test against the selected game version because historical descriptions of this case differ.

### 10.4. Minimum, maximum, and range clamping

```text
min r a b             -> min(a, b)
max r a b             -> max(a, b)
clamp r a lo hi       -> min(max(a, lo), hi)
lerp r a b t          -> a + (b - a) * clamp(t, 0, 1)
```

`min`, `max`, and `clamp` return `NaN` if the corresponding argument is `NaN`. `lerp` clamps the interpolation factor to `[0, 1]`.

### 10.5. Approximate-comparison precision

The `ap/na` formula uses the game's `float.epsilon`, not JavaScript `Number.EPSILON`. In `exact-ic10-math`, it is set to `1e-45`, an approximation of `System.Single.Epsilon`. At the same time, the built-in IC10 numeric constant `epsilon` is `5e-324`, or `Double.Epsilon`.

For exact compatibility, a compiler should call a verified implementation of the operation or explicitly reproduce the game formula instead of substituting the host platform's usual machine epsilon.

### 10.6. Bitwise operations and 53-bit precision

Game bitwise operations interpret operands as signed 64-bit integers, discarding the fractional part. Shifts use the lower 6 bits of the count, that is, the count modulo 64.

| Operation                        | Behavior                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------- |
| `and`, `or`, `xor`, `nor`, `not` | Bitwise, including the sign bit                                              |
| `sll`, `sla`                     | Left shift with zero fill; these forms are identical in IC10                 |
| `srl`                            | Logical right shift with zero fill                                           |
| `sra`                            | Arithmetic right shift with sign extension                                   |
| `rol`, `ror`                     | 64-bit rotation                                                              |
| `ext`                            | Field extraction, working range up to 53 bits                                |
| `ins`                            | Field insertion into the current register value, working range up to 53 bits |

Storing the result in a `double` limits exact integer precision to 53 bits. A compiler should not promise arbitrary exact 64-bit integers merely because an intermediate game operation uses 64 bits.

### 10.7. Bit fields

```text
ext result source offset length
ins result field offset length
```

`ext` extracts `length` bits starting at `offset` and places them in the low-order positions of the result.

`ins` first reads the old value of the result register, replaces the specified field with the low-order bits of `field`, and writes the result back to the same register:

```ic10
move r0 $DE0000EF
move r1 $ADBE
ins r0 r1 8 16   # r0 = $DEADBEEF
ext r2 r0 8 16   # r2 = $ADBE
```

Valid fields are limited to an offset and length within 53 bits; the length must be positive.

### 10.8. Bitwise and Boolean logic

`not 1` returns `-2` because it inverts all bits. For logical negation of a flag:

```ic10
seqz r0 r0        # 0 -> 1, nonzero -> 0
```

To normalize an arbitrary number to a Boolean:

```ic10
snez r0 r0        # 0 -> 0, nonzero -> 1
```

For already normalized flags, `and`, `or`, and `xor` perform the expected logical operations. For arbitrary values, normalize them first with `snez` if Boolean semantics are required.

---

## 11. Complete Instruction Reference

### 11.1. Notation

| Notation               | Meaning                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `r`                    | Destination register, including indirect form `rr?`                   |
| `a`, `b`, `c`, `value` | Number, register, `define`, built-in constant, `HASH()`, or `STR()`   |
| `dev`                  | `d?`, `db`, indirect port, or device reference                        |
| `id`                   | `ReferenceId`, directly or in a register                              |
| `logic`                | `LogicType`                                                           |
| `slotLogic`            | `LogicSlotType`                                                       |
| `slot`                 | Zero-based slot index                                                 |
| `type`, `name`         | Prefab hash and custom-name hash                                      |
| `bm`                   | `Average`, `Sum`, `Minimum`, `Maximum`, `Count`, or a number from 0–4 |
| `line`                 | Absolute label, line number, or register                              |
| `off`                  | Relative offset from the current line                                 |
| `addr`                 | Numeric memory-cell address                                           |

### 11.2. Miscellaneous instructions — 7

| Instruction | Syntax              | Semantics                                                             |
| ----------- | ------------------- | --------------------------------------------------------------------- |
| `alias`     | `alias name r?      | d?`                                                                   | Assign a name to a register or device |
| `define`    | `define name value` | Introduce a fixed numeric value                                       |
| `move`      | `move r a`          | `r = a`                                                               |
| `yield`     | `yield`             | Pause until the next game tick                                        |
| `sleep`     | `sleep a`           | Pause for `a` seconds                                                 |
| `hcf`       | `hcf`               | Halt and Catch Fire; emergency stop with a destructive in-game effect |
| `label`     | `label d? name`     | Deprecated port naming; use `alias`                                   |

In the game, `hcf` can destroy the chip and cause a fire in a flammable atmosphere; it is not an ordinary program-termination instruction.

### 11.3. Arithmetic and math — 20

| Instruction | Syntax              | Result                                                |
| ----------- | ------------------- | ----------------------------------------------------- |
| `add`       | `add r a b`         | `a + b`                                               |
| `sub`       | `sub r a b`         | `a - b`                                               |
| `mul`       | `mul r a b`         | `a * b`                                               |
| `div`       | `div r a b`         | `a / b` according to IEEE-754                         |
| `mod`       | `mod r a b`         | Mathematical modulo using the formula in Section 10.3 |
| `pow`       | `pow r a b`         | `a^b`                                                 |
| `sqrt`      | `sqrt r a`          | Square root                                           |
| `exp`       | `exp r a`           | `e^a`                                                 |
| `log`       | `log r a`           | Natural logarithm                                     |
| `abs`       | `abs r a`           | Absolute value                                        |
| `ceil`      | `ceil r a`          | Round up                                              |
| `floor`     | `floor r a`         | Round down                                            |
| `round`     | `round r a`         | To nearest, halfway to even                           |
| `trunc`     | `trunc r a`         | Discard the fractional part                           |
| `min`       | `min r a b`         | Minimum                                               |
| `max`       | `max r a b`         | Maximum                                               |
| `clamp`     | `clamp r a min max` | Clamp to the range `[min, max]`                       |
| `lerp`      | `lerp r a b c`      | Linear interpolation, with `c` clamped to `[0, 1]`    |
| `sgn`       | `sgn r a`           | `-1`, `0`, or `1`; returns 0 for `NaN`                |
| `rand`      | `rand r`            | Random number `0 <= r < 1`                            |

### 11.4. Trigonometry — 7

All angles and inverse-function results are expressed in radians.

| Instruction | Syntax        | Result                                                     |
| ----------- | ------------- | ---------------------------------------------------------- |
| `sin`       | `sin r a`     | Sine of `a`                                                |
| `cos`       | `cos r a`     | Cosine of `a`                                              |
| `tan`       | `tan r a`     | Tangent of `a`                                             |
| `asin`      | `asin r a`    | Arcsine                                                    |
| `acos`      | `acos r a`    | Arccosine                                                  |
| `atan`      | `atan r a`    | Arctangent                                                 |
| `atan2`     | `atan2 r a b` | Angle for `y = a`, `x = b`, selecting the correct quadrant |

Convert degrees to radians:

```ic10
mul r0 r0 deg2rad
sin r1 r0
```

### 11.5. Bitwise operations — 13

| Instruction | Syntax                      | Result                                        |
| ----------- | --------------------------- | --------------------------------------------- |
| `and`       | `and r a b`                 | Bitwise AND                                   |
| `or`        | `or r a b`                  | Bitwise OR                                    |
| `xor`       | `xor r a b`                 | Bitwise XOR                                   |
| `nor`       | `nor r a b`                 | Inverse of `a OR b`                           |
| `not`       | `not r a`                   | Bitwise inversion                             |
| `sll`       | `sll r a b`                 | Logical left shift                            |
| `sla`       | `sla r a b`                 | Arithmetic left shift, identical to `sll`     |
| `srl`       | `srl r a b`                 | Logical right shift                           |
| `sra`       | `sra r a b`                 | Arithmetic right shift                        |
| `rol`       | `rol r a b`                 | Rotate left                                   |
| `ror`       | `ror r a b`                 | Rotate right                                  |
| `ext`       | `ext r a offset length`     | Extract a field                               |
| `ins`       | `ins r field offset length` | Insert a field into the previous value of `r` |

### 11.6. Comparisons producing 0/1 and `select` — 21

| Condition               | Two operands  | Comparison with zero |
| ----------------------- | ------------- | -------------------- |
| `a == b`                | `seq r a b`   | `seqz r a`           |
| `a != b`                | `sne r a b`   | `snez r a`           |
| `a > b`                 | `sgt r a b`   | `sgtz r a`           |
| `a >= b`                | `sge r a b`   | `sgez r a`           |
| `a < b`                 | `slt r a b`   | `sltz r a`           |
| `a <= b`                | `sle r a b`   | `slez r a`           |
| Approximately equal     | `sap r a b c` | `sapz r a b`         |
| Approximately not equal | `sna r a b c` | `snaz r a b`         |
| `NaN`                   | `snan r a`    | —                    |
| Valid number            | `snanz r a`   | —                    |
| Device assigned         | `sdse r dev`  | —                    |
| Device not assigned     | `sdns r dev`  | —                    |

Separate ternary operation:

```text
select r a b c    # r = b if a != 0, else c
```

Branchless example:

```ic10
slt r2 r0 293.15
select r1 r2 1 0
s d1 On r1
```

### 11.7. Jumps and branches — 61

Unconditional forms:

| Instruction | Syntax     |
| ----------- | ---------- |
| `j`         | `j line`   |
| `jal`       | `jal line` |
| `jr`        | `jr off`   |

Complete name matrix for the six ordinary relations:

| Relation | Absolute | Absolute + `ra` | Zero   | Zero + `ra` | Relative | Relative zero |
| -------- | -------- | --------------- | ------ | ----------- | -------- | ------------- |
| `==`     | `beq`    | `beqal`         | `beqz` | `beqzal`    | `breq`   | `breqz`       |
| `!=`     | `bne`    | `bneal`         | `bnez` | `bnezal`    | `brne`   | `brnez`       |
| `>`      | `bgt`    | `bgtal`         | `bgtz` | `bgtzal`    | `brgt`   | `brgtz`       |
| `>=`     | `bge`    | `bgeal`         | `bgez` | `bgezal`    | `brge`   | `brgez`       |
| `<`      | `blt`    | `bltal`         | `bltz` | `bltzal`    | `brlt`   | `brltz`       |
| `<=`     | `ble`    | `bleal`         | `blez` | `blezal`    | `brle`   | `brlez`       |

Argument forms for each matrix row:

```text
bXX   a b line       bXXal a b line
bXXz  a line         bXXzal a line
brXX  a b off        brXXz a off
```

Approximate relations:

| Relation                | Absolute | Absolute + `ra` | Zero   | Zero + `ra` | Relative | Relative zero |
| ----------------------- | -------- | --------------- | ------ | ----------- | -------- | ------------- |
| Approximately equal     | `bap`    | `bapal`         | `bapz` | `bapzal`    | `brap`   | `brapz`       |
| Approximately not equal | `bna`    | `bnaal`         | `bnaz` | `bnazal`    | `brna`   | `brnaz`       |

Their arguments:

```text
bap/bna       a b tolerance line
bapal/bnaal   a b tolerance line
bapz/bnaz     a tolerance line
bapzal/bnazal a tolerance line
brap/brna     a b tolerance off
brapz/brnaz   a tolerance off
```

`NaN` check:

| Instruction | Syntax        | Condition                   |
| ----------- | ------------- | --------------------------- |
| `bnan`      | `bnan a line` | `a` is `NaN`, absolute jump |
| `brnan`     | `brnan a off` | `a` is `NaN`, relative jump |

Device checks:

| Instruction | Syntax                 | Condition                     |
| ----------- | ---------------------- | ----------------------------- |
| `bdse`      | `bdse dev line`        | Port is assigned              |
| `bdseal`    | `bdseal dev line`      | Same, writing `ra`            |
| `bdns`      | `bdns dev line`        | Port is not assigned          |
| `bdnsal`    | `bdnsal dev line`      | Same, writing `ra`            |
| `brdse`     | `brdse dev off`        | Relative assignment check     |
| `brdns`     | `brdns dev off`        | Relative non-assignment check |
| `bdnvl`     | `bdnvl dev logic line` | Property cannot be loaded     |
| `bdnvs`     | `bdnvs dev logic line` | Property cannot be written    |

Total: 3 unconditional + 36 ordinary comparisons + 12 approximate + 2 `NaN` checks + 8 device = 61 instructions.

### 11.8. Individual devices, slots, and reagents — 8

| Instruction | Syntax                        | Action                               |
| ----------- | ----------------------------- | ------------------------------------ |
| `l`         | `l r dev logic`               | Read a device property               |
| `s`         | `s dev logic value`           | Write a device property              |
| `ls`        | `ls r dev slot slotLogic`     | Read a slot property                 |
| `ss`        | `ss dev slot slotLogic value` | Write a slot property                |
| `lr`        | `lr r dev mode reagentHash`   | Read a reagent in the specified mode |
| `rmap`      | `rmap r dev reagentHash`      | Get the hash of a suitable item      |
| `ld`        | `ld r id logic`               | Read a property by `ReferenceId`     |
| `sd`        | `sd id logic value`           | Write a property by `ReferenceId`    |

### 11.9. Batch operations — 7

| Instruction | Syntax                               | Action                                            |
| ----------- | ------------------------------------ | ------------------------------------------------- |
| `lb`        | `lb r type logic bm`                 | Aggregate a property across all devices of a type |
| `lbn`       | `lbn r type name logic bm`           | Same, with a name filter                          |
| `lbs`       | `lbs r type slot slotLogic bm`       | Aggregate a slot property by type                 |
| `lbns`      | `lbns r type name slot slotLogic bm` | Same, with a name filter                          |
| `sb`        | `sb type logic value`                | Write a property to all devices of a type         |
| `sbn`       | `sbn type name logic value`          | Write to devices of a type and name               |
| `sbs`       | `sbs type slot slotLogic value`      | Write a slot property to all devices of a type    |

### 11.10. Stack and device memory — 10

| Instruction | Syntax           | Action                                                   |
| ----------- | ---------------- | -------------------------------------------------------- |
| `push`      | `push a`         | Write at `sp`, then increment `sp`                       |
| `pop`       | `pop r`          | Decrement `sp`, then read into `r`                       |
| `peek`      | `peek r`         | Read `stack[sp - 1]` without changing `sp`               |
| `poke`      | `poke addr a`    | Write the chip's own stack at an address                 |
| `get`       | `get r dev addr` | Read device memory; the network form is described in 9.9 |
| `put`       | `put dev addr a` | Write device memory                                      |
| `getd`      | `getd r id addr` | Read memory by `ReferenceId`                             |
| `putd`      | `putd id addr a` | Write memory by `ReferenceId`                            |
| `clr`       | `clr dev`        | Clear device memory                                      |
| `clrd`      | `clrd id`        | Clear memory by `ReferenceId`                            |

Instruction-set checksum: `7 + 20 + 7 + 13 + 21 + 61 + 8 + 7 + 10 = 154` documented instructions. The local core's executable registry contains 153 of them; the deprecated `label` appears only in metadata.

---

## 12. Advanced Examples

### 12.1. Recursive factorial

Example convention: `r0` contains the argument and result, and the function may modify `r0–r1`. Each frame occupies two cells: saved `ra` and original `n`.

```ic10
move sp 0

main:
move r0 5
jal factorial
s db Setting r0       # 120
yield
j main

factorial:
push ra
push r0
bgt r0 1 factorial_recursive
move r0 1             # 0! and 1!
j factorial_done

factorial_recursive:
sub r0 r0 1
jal factorial         # r0 = (n - 1)!
peek r1               # Original n of this frame.
mul r0 r0 r1

factorial_done:
pop r1                # Discard the saved n.
pop ra
j ra
```

Order in the recursive branch:

1. the current `n` is already at the top of the frame;
2. after `jal factorial`, the nested call completely removes its own frame;
3. `peek r1` reads the current frame's `n`;
4. `mul` calculates `n! = n * (n - 1)!`;
5. the common epilogue removes the saved `n` and restores `ra`.

Recursion depth must be limited: for this version, the maximum theoretical memory depth is 256 frames, excluding other stack data. Additional arrays and frames reduce this limit, while the execution budget determines how many game ticks the calculation takes.

### 12.2. Moving average in a ring buffer

The program stores the last eight temperatures in cells `stack[0..7]`. `sp = 8` reserves this area and leaves the rest of the stack free for calls. The sum is updated in a constant number of operations: once the buffer is full, the oldest value is subtracted and the new value is added.

Connections: gas sensor on `d0`, display on `d1`.

```ic10
alias Sensor d0
alias Display d1
alias Sum r0
alias TempC r1
alias Oldest r2
alias Index r3
alias Count r4
alias Average r5
define N 8

move sp N             # Reserve stack[0..7] for the ring buffer.
move Sum 0
move Index 0
move Count 0
s Display Mode DisplayMode.Celsius

main:
yield
bdns Sensor main
l TempC Sensor Temperature
sub TempC TempC 273.15
bge Count N replace_sample

add Sum Sum TempC
add Count Count 1
j store_sample

replace_sample:
get Oldest db Index
sub Sum Sum Oldest
add Sum Sum TempC

store_sample:
poke Index TempC
add Index Index 1
mod Index Index N
div Average Sum Count
s Display Setting Average
j main
```

Important properties of the solution:

- `poke` and `get db` access fixed cells without changing `sp`;
- `Count` grows only up to `N`, so division by zero is impossible after the first successful write;
- `mod Index Index N` creates the ring index;
- on restart, initialization explicitly resets `Sum`, `Index`, `Count`, and `sp`.

### 12.3. Airlock as a finite-state machine with subroutines

This is a complete structural framework for a two-button airlock. Waiting states poll once per tick; the door-closing and ventilation-off subroutines have balanced calls.

Connections and setup:

- `d0` — inner door;
- `d1` — outer door;
- `d2` — chamber gas sensor;
- `d3` — exit request;
- `d4` — entry request;
- active vents of type `StructureActiveVent` are named `Airlock Fill` and `Airlock Drain` with a Labeller.

```ic10
alias Inner d0
alias Outer d1
alias Sensor d2
alias OutRequest d3
alias InRequest d4
define VENT HASH("StructureActiveVent")
define FILL_NAME HASH("Airlock Fill")
define DRAIN_NAME HASH("Airlock Drain")
define LOW_PRESSURE 1
define HIGH_PRESSURE 100

move sp 0
sbn VENT FILL_NAME Mode Vent.Outward
sbn VENT DRAIN_NAME Mode Vent.Inward
jal vents_off
jal seal

idle:
yield
l r0 OutRequest Activate
bgtz r0 prepare_out
l r0 InRequest Activate
bgtz r0 prepare_in
j idle

prepare_out:
jal seal
sbn VENT DRAIN_NAME On 1

drain_wait:
yield
bdns Sensor fault
l r0 Sensor Pressure
bgt r0 LOW_PRESSURE drain_wait
jal vents_off
s Outer Open 1
j wait_release

prepare_in:
jal seal
sbn VENT FILL_NAME On 1

fill_wait:
yield
bdns Sensor fault
l r0 Sensor Pressure
blt r0 HIGH_PRESSURE fill_wait
jal vents_off
s Inner Open 1
j wait_release

wait_release:
yield
l r0 OutRequest Activate
l r1 InRequest Activate
or r0 r0 r1
bgtz r0 wait_release
j idle

fault:
jal vents_off
jal seal

fault_wait:
yield
bdns Sensor fault_wait
j wait_release

vents_off:
sbn VENT FILL_NAME On 0
sbn VENT DRAIN_NAME On 0
j ra

seal:
s Inner Open 0
s Outer Open 0

seal_wait:
yield
l r0 Inner Open
l r1 Outer Open
add r0 r0 r1
bgtz r0 seal_wait
j ra
```

The state machine has states `idle`, `drain_wait`, `fill_wait`, `wait_release`, and `fault_wait`. Waiting for button release prevents a long press from immediately triggering another cycle. If the sensor is lost, ventilation turns off and the doors close.

Before using it in the game, verify the threshold values and properties of the specific doors, buttons, and vents against Stationpedia; the code structure remains the same.

### 12.4. Bitwise protocol between networks

Packet format: bits `0–7` contain the message code, and bits `8–23` contain a 16-bit value. The network channel stores the already packed number.

```ic10
# Transmitter: r1 = message code, r2 = 16-bit payload.
move r0 0
ins r0 r1 0 8
ins r0 r2 8 16
# Packed packet: r0 = 256005 ($3E805).
s db:0 Channel0 r0

# Receiver: read the same network channel.
l r0 db:0 Channel0
bnan r0 no_message
ext r1 r0 0 8
ext r2 r0 8 16
# Decoded values: r1 = 5 and r2 = 1000 for this packet.
# Use r1 and r2 here.

no_message:
```

Values must fit into their allocated fields before packing. `ins` masks a field to the specified length, but range checking in the high-level language makes the protocol clearer and allows errors to be detected before code generation.

---

## 13. Recommendations for a Higher-Level Language

### 13.1. Fix the target profile

A compiler needs an explicitly versioned profile:

- instruction set and signatures;
- game numeric semantics;
- catalog of devices, properties, and slots;
- line, byte, and execution limits;
- function ABI;
- selected behavior for discrepancies between the game and emulator.

Distinguish the `stationeers-game` profile from the profile of a specific emulator. Tests should indicate which profile is being verified.

### 13.2. Static types over numbers

All these values are numeric at runtime, but the frontend can distinguish:

```text
number, bool,
DeviceRef, DeviceId,
PrefabHash, NameHash, ItemHash, ReagentHash,
LogicType, LogicSlotType, BatchMode, ReagentMode,
StackAddress, LineAddress
```

This makes it possible to diagnose common errors:

- passing a `NameHash` instead of a `PrefabHash`;
- using a port index as a `ReferenceId`;
- writing to a read-only property;
- using the wrong aggregation mode;
- applying `sin` to a value marked as degrees;
- extending a bit field beyond 53 bits.

Text literals are needed at compile time for `HASH()` and `STR()`. Dynamic strings would require a separate numeric representation and a runtime library.

### 13.3. Intermediate representation

A convenient pipeline:

```text
source
  -> AST
  -> typed AST
  -> SSA / high-level IR
  -> basic-block IR with explicit device effects
  -> register allocation and stack layout
  -> IC10 instruction selection
  -> physical line layout
  -> label and relative-offset resolution
  -> limit checks and final assembly
```

The basic-block IR explicitly represents:

- conditional and unconditional edges;
- calls and returns;
- device reads and writes;
- `yield`, `sleep`, `rand`, and possible errors;
- stack accesses and changes to `sp`/`ra`.

### 13.4. Lowering control constructs

Recommended mappings:

| High-level construct        | IC10                                                        |
| --------------------------- | ----------------------------------------------------------- |
| `if (a < b)`                | `blt` or the inverse condition with an exit label           |
| `while`                     | Start label, inverse exit condition, backward `j`           |
| `bool x = a > b`            | `sgt`                                                       |
| `cond ? x : y`              | `select`, if both values can safely be evaluated in advance |
| `switch` with a dense range | Bounds check and `jr` table                                 |
| Call                        | Populate arguments, `jal`, read `r0–r1`                     |
| Return                      | Restore the frame, `j ra`                                   |
| Fixed-length array          | Reserved stack area                                         |
| `x++`                       | `add x x 1`                                                 |

`&&` and `||` require a decision about short-circuit semantics. If the right-hand side reads a device, divides by a variable, or calls a function, evaluating both operands in advance changes behavior. In that case, separate basic blocks and conditional branches are needed.

### 13.5. Register allocation

The allocator accounts for:

- only 16 general-purpose registers;
- the special roles of `sp` and `ra`;
- the caller-saved/callee-saved ABI;
- indirect `rr?` addressing, which requires a valid numeric register number;
- value liveness across calls, `yield`, and `sleep`;
- the cost of spilling to the stack;
- pressure from temporary values during expression evaluation.

A register can be reserved as a frame pointer, but this reduces the number of available cells and does not provide free memory access: reading a frame still requires `get db` or `sp` manipulation.

### 13.6. Stack partitioning

A practical layout:

```text
0 .. DATA_SIZE - 1       static arrays, protocol buffers
DATA_SIZE .. 511         call frames and spills
```

Program startup:

```ic10
move sp DATA_SIZE
```

The compiler calculates `DATA_SIZE`, the static maximum frame usage for a nonrecursive call graph, and checks the maximum size. Recursion needs a dynamic depth check or a documented limit.

A single global memory means that long-lived arrays, ring buffers, and call frames must have a coordinated layout. Example 12.2 demonstrates data reservation through initial `sp = N`.

### 13.7. Cost of local variables

Register access takes one operand-read instruction. Access to an arbitrary cell in the chip's own stack may require:

- `get db address` on a supported housing;
- saving `sp` to a register, setting `address + 1`, `peek`, and restoring `sp` in the portable version.

Therefore, the optimizer should:

- keep hot local variables in registers;
- share temporary storage across nonoverlapping lifetimes;
- reduce expression depth;
- distinguish addressable variables from variables for which SSA is sufficient;
- avoid unnecessary caller-saved register spills around calls.

### 13.8. Side effects and optimizations

Separate operation classes:

| Class             | Examples                              | Optimization constraint                                            |
| ----------------- | ------------------------------------- | ------------------------------------------------------------------ |
| Pure calculations | `add`, `sub`, `min`, `round`          | Can be reordered while preserving dependencies and error semantics |
| State generator   | `rand`                                | Preserve the number and order of calls                             |
| External read     | `l`, `ld`, `ls`, `lb`, `get`          | Treat as observable access to mutable state                        |
| External write    | `s`, `sd`, `ss`, `sb`, `put`          | Preserve order and exact count                                     |
| Time              | `yield`, `sleep`                      | Do not move operations across a boundary without analysis          |
| Chip control      | `hcf`, changes to `sp`, `ra`, `alias` | Require conservative analysis                                      |

Useful peephole optimizations:

- normalize a condition directly into `bgtz`, `beqz`, and other zero forms;
- replace a small assignment branch with `select`;
- use immediate numeric operands instead of loading a constant into a register;
- choose an `s*` instruction to materialize a Boolean value;
- reduce physical lines and comments in a release build;
- use batch writes instead of a loop when the semantics truly match.

### 13.9. Time and transactions

Automatically inserting `yield` affects observable behavior. Game ticks may pass between reading an input and writing an output, and devices may change. Therefore, suspension points should be an explicit part of the high-level language semantics.

Specific scenarios:

- main polling loop — one `yield` per iteration;
- waiting for a condition — `yield` inside the loop;
- sequence of device commands — group critical reads and writes into one iteration;
- function containing `yield` — the caller must account for suspension and the saved frame;
- `sleep` — argument is in seconds, not ticks.

The 128-line budget can still suspend a long block. The compiler can estimate the worst-case number of executed lines between explicit boundaries and report excess.

### 13.10. Layout and limits

The final assembler backend must perform a second pass after placing all lines:

1. assign an index to each physical line;
2. calculate label values;
3. substitute absolute targets;
4. calculate `target_PC - current_PC` for `jr` and `br*`;
5. validate computed jump tables;
6. check 128 lines, 90 characters, and 4096 bytes;
7. repeat the check after any formatting change.

Labels are resolved before line optimization is complete: deleting a comment or blank line changes numeric addresses, although valid symbolic references are automatically recalculated.

### 13.11. Error model

High-level program checks can be lowered to explicit guard branches:

- `bdns`/`bdse` for device presence;
- `bdnvl`/`bdnvs` for property support;
- `Count` and `snan` for batch reads;
- divisor check before `div` if the language requires a strict error;
- `sp` check before dynamic frame allocation;
- index range check before a `jr` table;
- `-1` check after enumerating devices on a network.

The policy for `NaN`, infinities, stack overflow, and missing devices must be part of the high-level language specification.

### 13.12. Compiler testing strategy

Minimum set:

1. **Golden tests** — stable generated IC10 for small constructs.
2. **Execution tests** — registers, stack, PC, and devices after a specified number of steps.
3. **Math conformance** — comparison with `exact-ic10-math`, including `NaN`, infinities, rounding, and bit fields.
4. **ABI tests** — nested calls, early returns, recursion, and register spills.
5. **Layout tests** — comments, blank lines, negative relative offsets, and size limits.
6. **Device tests** — pins, `ReferenceId`, slots, batch modes, and empty device sets.
7. **Timing tests** — `yield`, `sleep`, the 128-line budget, and preservation of live values.
8. **Differential tests** — game profile versus emulator profile with an explicit list of expected differences.
9. **In-game smoke tests** — verify the final code in the selected Stationeers version.

---

## 14. Common Mistakes

| Mistake                                           | Consequence                                                            | Solution                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------ |
| Compare temperature with `20` instead of `293.15` | Incorrect thresholds                                                   | Use kelvins or an explicit conversion      |
| Loop without `yield`                              | Multiple iterations on the same data and a pause at an arbitrary point | One explicit `yield` per iteration         |
| Assume registers are zero at startup              | Dependence on previous chip state                                      | Initialize all state used                  |
| Fail to set `sp`                                  | Stack starts from the previous pointer                                 | `move sp ...` during initialization        |
| Nested `jal` without saving `ra`                  | Return goes to the wrong place                                         | `push ra` / `pop ra`                       |
| Unbalanced early return                           | Growing or corrupted stack                                             | Single function epilogue                   |
| `not` instead of logical negation                 | `not 1 = -2`                                                           | `seqz` for a flag                          |
| Exact floating-point equality                     | Desired state is missed                                                | `sap`/`bap` or threshold comparisons       |
| `dr0` instead of a register with `ReferenceId`    | Accesses a port instead of an instance                                 | Distinguish `dr0` from `r0`                |
| Assign an alias only in code                      | Physical port remains unconfigured                                     | Configure the screws with a screwdriver    |
| Slot indices starting at 1                        | Reads the adjacent slot                                                | Number slots from 0                        |
| `sb` on a shared network                          | Changes every device of that type                                      | Use `sbn` with a name                      |
| Average of an empty set                           | `NaN`                                                                  | Check `Count` or `snan`                    |
| `jr 0` as a no-op                                 | Repeats the same line forever                                          | Use offset 1 for the next line             |
| Manual numeric targets                            | Targets shift after editing                                            | Use labels and final backend recalculation |
| Exact 64-bit integers everywhere                  | Loss of low-order bits when stored                                     | Limit precision to 53 bits                 |
| Main thread falls through into a function body    | Executes the function without a call                                   | End the main section with a jump           |
| `hcf` for an ordinary stop                        | Destructive in-game effect                                             | Stop the loop with a waiting state         |
| Saving only instructions                          | Comments and blank lines still take space                              | Check the final physical source            |

---

## 15. Property and Constant Reference

### 15.1. Mathematical constants

| Name      |               Value |
| --------- | ------------------: |
| `pi`      |   3.141592653589793 |
| `tau`     |   6.283185307179586 |
| `deg2rad` | 0.01745329238474369 |
| `rad2deg` |  57.295780181884766 |
| `rgas`    |    8.31446261815324 |
| `epsilon` |              5e-324 |
| `nan`     |               `NaN` |
| `pinf`    |         `+Infinity` |
| `ninf`    |         `-Infinity` |

### 15.2. Frequently used `LogicType` values

The short name and full `LogicType.Name` form denote the same number.

| Name                 | Value | Name                 | Value |
| -------------------- | ----: | -------------------- | ----: |
| `None`               |     0 | `Power`              |     1 |
| `Open`               |     2 | `Mode`               |     3 |
| `Error`              |     4 | `Pressure`           |     5 |
| `Temperature`        |     6 | `Activate`           |     9 |
| `Lock`               |    10 | `Charge`             |    11 |
| `Setting`            |    12 | `Reagents`           |    13 |
| `RatioOxygen`        |    14 | `RatioCarbonDioxide` |    15 |
| `RatioNitrogen`      |    16 | `Horizontal`         |    20 |
| `Vertical`           |    21 | `SolarAngle`         |    22 |
| `Maximum`            |    23 | `Ratio`              |    24 |
| `PowerPotential`     |    25 | `PowerActual`        |    26 |
| `Quantity`           |    27 | `On`                 |    28 |
| `RequiredPower`      |    33 | `Color`              |    38 |
| `RecipeHash`         |    41 | `CompletionRatio`    |    61 |
| `PowerGeneration`    |    65 | `TotalMoles`         |    66 |
| `Volume`             |    67 | `Output`             |    70 |
| `TemperatureSetting` |    72 | `PressureSetting`    |    71 |
| `PrefabHash`         |    84 | `ForceWrite`         |    85 |
| `SignalStrength`     |    86 | `SignalID`           |    87 |
| `Time`               |   102 | `SolarIrradiance`    |   176 |
| `LineNumber`         |   173 | `ReferenceId`        |   217 |
| `NameHash`           |   268 | `StackSize`          |   280 |

### 15.3. `LogicSlotType`

| Name           | Value | Name            | Value |
| -------------- | ----: | --------------- | ----: |
| `None`         |     0 | `Occupied`      |     1 |
| `OccupantHash` |     2 | `Quantity`      |     3 |
| `Damage`       |     4 | `Efficiency`    |     5 |
| `Health`       |     6 | `Growth`        |     7 |
| `Pressure`     |     8 | `Temperature`   |     9 |
| `Charge`       |    10 | `ChargeRatio`   |    11 |
| `Class`        |    12 | `PressureWaste` |    13 |
| `PressureAir`  |    14 | `MaxQuantity`   |    15 |
| `Mature`       |    16 | `PrefabHash`    |    17 |
| `Seeding`      |    18 | `LineNumber`    |    19 |
| `Volume`       |    20 | `Open`          |    21 |
| `On`           |    22 | `Lock`          |    23 |
| `SortingClass` |    24 | `FilterType`    |    25 |
| `ReferenceId`  |    26 | `HarvestedHash` |    27 |
| `Mode`         |    28 | `MaturityRatio` |    29 |
| `SeedingRatio` |    30 | `FreeSlots`     |    31 |
| `TotalSlots`   |    32 |                 |       |

### 15.4. Colors

| Constant      | Value | Constant       | Value |
| ------------- | ----: | -------------- | ----: |
| `Color.Blue`  |     0 | `Color.Gray`   |     1 |
| `Color.Green` |     2 | `Color.Orange` |     3 |
| `Color.Red`   |     4 | `Color.Yellow` |     5 |
| `Color.White` |     6 | `Color.Black`  |     7 |
| `Color.Brown` |     8 | `Color.Khaki`  |     9 |
| `Color.Pink`  |    10 | `Color.Purple` |    11 |

Complete machine-readable data:

- `ic10/src/Defines/consts.ts` — constants, `LogicType`, `LogicSlotType`, gases, colors, and modes;
- `ic10/src/Defines/devices.ts` — prefabs, hashes, properties, slots, ports, and access permissions;
- `ic10/src/Defines/items.ts` — items and their hashes;
- `ic10/src/Defines/reagents.ts` — reagents;
- `assets/source/languages/EN/instructions.json` — source instruction descriptions;
- `assets/source/languages/RU/instructions.json` — Russian descriptions.

A compiler should preferably use a generated, versioned catalog instead of manually duplicating hundreds of values.

---

## 16. Local Emulator Differences

The following differences are confirmed by reading the current source code. They matter specifically for interpreting test results; the main specification above follows game data and documentation.

| Area                               | Game and metadata                                                              | Current local core                                                                                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Return address                     | `jal`/taken `*al` saves the next line, `PC + 1`                                | `RealContext.writeReturnAddress()` writes the current call line (`RealContext.ts:58–84`)                                                                         |
| Return in examples                 | `jal function` + `j ra` continues after the call                               | In the current revision, this return reaches the call again; a conformance test needs an `ra = from + 1` adapter or a core fix                                   |
| `sapz`, `snaz`                     | Two operands: value and tolerance                                              | Implemented as unary operations (`Condition.ts:527–548`)                                                                                                         |
| `define name 0`                    | Zero is an ordinary numeric value                                              | `DefineInstruction` checks the value with a truthy condition and incorrectly rejects 0                                                                           |
| `_` separator in `$...` and `%...` | Game notation allows visual separators                                         | `parseInt` stops at the first `_`, so only the beginning of the literal is read                                                                                  |
| `sap` and related-form tolerance   | Uses game `float.epsilon * 8`; in exact-math this is approximately `1e-45 * 8` | `Condition.ts` calculates `EPS` from built-in `epsilon = 5e-324`                                                                                                 |
| `bapz`, `bnaz`, and related forms  | Retain the tolerance argument                                                  | The implementation uses a unary near-zero predicate                                                                                                              |
| `bdnvl`                            | Branches when a load is invalid                                                | Branches when `canLoad... == true` (`Device.ts:405–411`)                                                                                                         |
| `bdnvs`                            | Branches when a write is invalid                                               | Branches when `canStore... == true` (`Device.ts:451–457`)                                                                                                        |
| Empty stack                        | Game `pop`/`peek` report underflow                                             | Return 0 (`RealContext.ts:388–404`)                                                                                                                              |
| `Count`                            | Batch mode 4 is present in game constants                                      | `calculateBatchResult()` handles only Average/Sum/Minimum/Maximum                                                                                                |
| Empty batch read                   | Depends on the mode: `nan`, `0`, `ninf`, etc.                                  | A common branch returns 0 before mode calculation (`RealContext.ts:257–283`)                                                                                     |
| `lr Required`, `lr Recipe`         | Return recipe data                                                             | Marked TODO and return 0 with a warning (`RealContext.ts:588–595`)                                                                                               |
| `rol`, `ror`                       | Game 64-bit rotations                                                          | Use 32-bit JS operators `                                                                                                                                        | 0`, `<<`, `>>>` (`Math.ts:809–862`) |
| `ins`                              | `ins r field offset length` preserves the old value of `r` and inserts a field | `InsInstruction` passes arguments to `icMath.ins` in an order different from the helper implementation; checking the packet in 12.4 produces 0 instead of 256005 |
| Negative `jr`                      | General rule `PC + offset`                                                     | A separate branch subtracts `abs(offset) + 1` (`Jump.ts:215–225`)                                                                                                |
| `yield`                            | Stops execution until the next game tick                                       | The real-context method is empty; `sleep` uses `setTimeout` (`RealContext.ts:641–647`)                                                                           |
| Sandbox jumps                      | Should validate game control flow                                              | `SandboxContext.setNextLineIndex()` always only increments the line                                                                                              |
| Initial state                      | Registers and stack can persist between programs                               | `Chip.reset()` clears memory and fills registers with zeros                                                                                                      |
| `get db:0 index` enumeration       | Returns the `ReferenceId` of a network element                                 | `GetInstruction` routes the arguments to an ordinary device-stack read                                                                                           |
| Registry contents                  | 154 metadata entries, including deprecated `label`                             | 153 executable instructions; `label` is absent from the registry                                                                                                 |

Additional infrastructure details:

- By default, `Ic10Runner` stops at a jump-count limit rather than the game budget of 128 lines per tick.
- `#seed:...;` and `#debug:...;` comments are tooling extensions and are not part of game syntax.
- `exact-ic10-math` is a separate compatibility library, but core call sites and individual new instructions still need differential tests.
- Metadata generators and executable classes are different sources of truth; when they disagree, the priority for a game compiler must be explicitly fixed.

The IcX backend avoids the `jal` return-address discrepancy by emitting `move ra return_label` followed by `j function_label`. Function epilogues still return through `j ra`, so the same generated code follows the game's documented convention and executes correctly in the current emulator.

For compiler development, it is useful to store these differences as a machine-readable conformance manifest: name, profile, expected result, and test reference. An emulator fix then automatically becomes removal of the corresponding exception, rather than a hidden change to the language specification.

---

## 17. Sources

### 17.1. Local repositories

**`ic10` — machine model and execution:**

- `ic10/src/Core/Chip.ts` — 18 registers, `sp = 16`, `ra = 17`, stack of 512;
- `ic10/src/Core/Stack.ts` — addressable memory;
- `ic10/src/Core/Housing.ts` — `db`, ports, and local memory;
- `ic10/src/Ic10/Ic10Runner.ts` — lexer, physical lines, steps, and jump limit;
- `ic10/src/Ic10/Context/RealContext.ts` — PC, `sp`, devices, batch modes, and reagents;
- `ic10/src/Ic10/Helpers/ArgumentParse.ts` — numbers, `HASH`, `STR`, `rr?`, `dr?`, and ports;
- `ic10/src/Ic10/Instruction/Jump.ts` — `j`, `jal`, `jr`;
- `ic10/src/Ic10/Instruction/Condition.ts` — comparisons and branches;
- `ic10/src/Ic10/Instruction/Device.ts` — devices, slots, reagents, and memory;
- `ic10/src/Ic10/Instruction/Math.ts` — math and bitwise operations;
- `ic10/src/Ic10/Instruction/Misc/StackInstruction.ts` — `push`, `pop`, `peek`, `poke`;
- `ic10/src/Defines/instructions.ts` — 154 documented entries;
- `ic10/src/Defines/consts.ts` and `ic10/src/Defines/devices.ts` — game constants and catalog;
- `ic10/samples/stationeers_ic10-main/` — practical programs, including functions, batch I/O, and indirect addressing.

**`IcX` — high-level language and implemented function ABI:**

- `IcX/src/syntax/parser.ts` and `IcX/src/syntax/ast.ts` — `func` declarations, parameters, calls, and `return`;
- `IcX/src/analysis/analyzer.ts` — function symbols, lexical scopes, arity checks, and recursive-call detection;
- `IcX/src/backend/allocator.ts` — static parameter and local-memory allocation;
- `IcX/src/backend/generator.ts` — explicit return labels, function prologues/epilogues, and source maps;
- `IcX/tests/functions.test.ts` — execution, nested and forward calls, early/default returns, pinned/spill allocation, diagnostics, formatting, and LSP integration;
- `IcX/README.md` and `IcX/README_ru.md` — user-facing function syntax and semantics.

**`exact-ic10-math` — numeric compatibility:**

- `exact-ic10-math/src/math.ts` — arithmetic, `mod`, `lerp`;
- `exact-ic10-math/src/rounding.ts` — half-to-even rounding;
- `exact-ic10-math/src/comparison.ts` — comparisons and approximate precision;
- `exact-ic10-math/src/bitwise.ts` — 64-bit operations and 53-bit fields;
- `exact-ic10-math/src/ascii.ts` — `STR`/ASCII packing;
- `exact-ic10-math/src/crc.ts` — game CRC-32;
- `exact-ic10-math/src/test/` — exact edge cases.

**Tools and data:**

- `assets/source/languages/EN/instructions.json` and translations — source game descriptions;
- `monaco-lang-ic10/src/syntaxDefenition.ts` — lexical highlighting, registers, channels, and literals;
- `vscode-ic10/syntaxes/ic10.tmLanguage.json` — generated mnemonic list;
- `vscode-ic10/snippets/ic10.json` — common constructs;
- `stationeers-code-simulator-v2` — emulator consumer and browser execution environment.

### 17.2. External references

- [Stationeers Community Wiki — IC10](https://stationeers-wiki.com/IC10): registers, stack, ticks, properties, and the core instruction set.
- [Stationeers Community Wiki — IC10/instructions](https://stationeers-wiki.com/IC10/instructions): complete signatures and special cases.
- [Stationeers Community Wiki — Advanced IC10 Programming](https://stationeers-wiki.com/Advanced_IC10_Programming): functions, nested calls, jump tables, and device discovery.
- [Stationeers Community Wiki — Integrated Circuit (IC10)](<https://stationeers-wiki.com/Integrated_Circuit_(IC10)>): program size and chip-state persistence.
- [IC10 Cheat Sheet](https://simpauljack.com/tools/ic10-cheatsheet/): an additional compact cross-check of modern mnemonics.

This document is intended for use together with the repositories' versioned machine-readable data. For a new instruction or game change, update the catalog, signatures, semantic tests, and conformance manifest in one coordinated revision.
