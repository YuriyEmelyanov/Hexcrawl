"""Find creator-stated functions in joined original campaign body and short offer."""
from review_creator_reward_corroboration import HELD, pledge_text
from review_historical_full_stories import fragments, INTENT, INCLUSION, MIXED
from review_creator_specific_operations import review as operation
from review_creator_specific_public_deliverables import review as deliverable
from review_creator_literal_subject import review as subject
from review_direct_physical_application import rule as physical
from review_direct_materials_and_production import rule as materials
from review_direct_authored_publication import rule as publication
from review_creator_specific_public_deliverables import rx


CREATOR_COMMITMENT=rx(r"\b(?:our goal|my goal|our project|my project|we are|we're|"
    r"please help|help us|help me|your pledge|your support|we will|I will|will receive|"
    r"money raised|need funding|kickstart(?:er)? project|help fund|fundraising for|"
    r"is to fund|donate to|raising money|raising funds|would like to|are looking to)\b")


def review(title, blurb, story, rewards, category):
    if len(story)<125:
        return None,None
    pledge=pledge_text(rewards)
    full=f"{title}\n{blurb}\n{story}\n{pledge}"
    if HELD.search(full) or INCLUSION.search(full) or MIXED.search(full):
        return None,None
    lines=[x for x in fragments(story[:7400]) if 35<len(x)<640]
    money=[x for x in lines if CREATOR_COMMITMENT.search(x)]
    if not money:
        return None,None
    category=category.lower()+"/"
    candidates={}
    for detector in (operation,deliverable,subject,physical,materials,publication):
        for declared in money:
            rule,basis=detector(title,declared,category)
            if rule:
                candidates[rule]=(basis,declared[:185])
        if candidates:
            break
    if len(candidates)!=1:
        return None,None
    status,(basis,declared)=next(iter(candidates.items()))
    return status+"_body_commitment",{"positive_evidence":basis,"creator_commitment":declared}
