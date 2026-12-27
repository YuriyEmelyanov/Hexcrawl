"""Apply the new concrete board-product and practical-use rules to older original pitches."""
from review_direct_board_game_formats import exclusion as board
from review_professional_source_purposes import classify as practical
from review_pinned_native_archives import PROTECTED_GEOMETRY, PRIMARY_TABLETOP

def exclusion(title, pitch, category):
    c=category or ""
    if PROTECTED_GEOMETRY.search(title+" "+pitch) and PRIMARY_TABLETOP.search(title+" "+pitch):
        return None,"protected geometry or campaign evidence"
    status,basis=board(title,pitch,c)
    if status:
        return status,basis
    status,basis=practical(title,pitch,"",c.split("/",1)[0].title())
    if status:
        return status,f"{basis['product']} | {basis['purpose']}"
    return None,"no specific author-stated product function"
