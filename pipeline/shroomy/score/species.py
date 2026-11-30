"""Species filters (pure numpy, easy to test).

A species filter changes ONLY the habitat filter and the season window [BRIEF]:
- habitat: the cell's likely tree must be one of the species' trees, and its
  altitude band one of the species' bands (config/species.yaml);
- season: outside the species' months the score is 0; inside, the season factor is 1.
Every other factor and weight is the same as the general map.
"""
import numpy as np



def general_habitat(habitat_filter, likely_tree, trees):
    """General map habitat: open forest whose likely tree is a partner tree [S7]."""
    return (np.asarray(habitat_filter) > 0) & np.isin(np.asarray(likely_tree).astype(int), trees)


def species_habitat(habitat_filter, likely_tree, band, spec):
    """True where the cell is open forest with one of this species' trees and bands."""
    return ((np.asarray(habitat_filter) > 0)
            & np.isin(np.asarray(likely_tree).astype(int), spec["trees"])
            & np.isin(np.asarray(band).astype(int), spec["bands"]))


def in_season(month: int, spec) -> bool:
    return int(month) in spec["months"]


def months_text(months) -> str:
    """[10, 11, 12, 1] -> 'Oct-Jan'. Assumes the months run in order (wrapping the new year)."""
    names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    return names[months[0] - 1] if len(months) == 1 else f"{names[months[0] - 1]}-{names[months[-1] - 1]}"
