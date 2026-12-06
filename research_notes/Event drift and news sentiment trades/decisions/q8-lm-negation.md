# Q8: Negation handling for LM tone

**Decision:** count a Positive word as negated when one of **no, not, none, neither, never, nobody** appears within the **3 words before it**. Negate positive words only, not negative ones. Net positive = Positive - negated Positive. Remove a negated positive word from the positive count, and do not add it to the negative count, because LM do not. Confidence: high. This is the authors' published rule, quoted below.

## Primary source
Loughran and McDonald (2011), *J. Finance* 66(1), 35-65, p. 44 (https://doi.org/10.1111/j.1540-6261.2010.01625.x):
> "We account for simple negation only for Fin-Pos words. Simple negation is taken to be observations of one of six words (no, not, none, neither, never, nobody) occurring within three words preceding a positive word. We would not expect to see phrases such as 'not terrible earnings' in a report, so we do not consider negation for the negative word lists."

They explain why on p. 37: negative news is often framed with positive words ("did not benefit"), but positive news is rarely framed with negated negative words ("not downgraded").

## Later LM practice
LM's own 10-X summary data (https://sraf.nd.edu/sec-edgar-data/lm_10x_summaries/) defines `N_Negation` as "a count of cases where negation occurs within **four or fewer** words from a word identified as positive". It uses the same six words, from Totie (1991), *Negation in Speech and Writing*. It says the net positive count "should be calculated as the Positive word count minus the count for Negation". The authors also warn that most important negations are too subtle for this rule to catch.

So the two LM sources disagree slightly: 3 words before the positive word in the paper, "within four or fewer" in the data documentation. We use the paper's 3-word, preceding-only rule because it is the published, peer-reviewed definition. The difference has little effect.

## How our default differs
- Our default adds **nor** and **n't** and drops **nobody**. LM's list has no nor and no n't. LM tokens are letters only, so "didn't" becomes "didn" + "t" and the rule misses it. To match LM, use their six words exactly. If we add "n't" (e.g. "didn't", "isn't") for news text, record it as our own change.
- The other parts of our default (preceding-only, 3 words) match LM 2011. Our default makes a negated positive word count as negative. LM instead removes it from the positive count and does not add it to the negative count.
- Some later papers keep the 3-word window and also stop it at a sentence boundary. We saw this in a search snippet and did not check which paper it came from. It is a reasonable refinement.
